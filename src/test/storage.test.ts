import { beforeEach, describe, expect, it } from 'vitest'
import {
  clearActiveSession,
  createBackupJson,
  deleteSession,
  loadInitialState,
  parseBackupJson,
  replaceAllSessions,
  resetDbConnectionForTests,
  saveActiveSession,
  saveSession,
  saveSettings,
} from '../storage/db'
import { createManualSession, startNewSession } from '../domain/feedingLogic'

async function clearStorage() {
  await resetDbConnectionForTests()
  localStorage.clear()
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase('nuzzle-db')
    req.onsuccess = () => resolve()
    req.onerror = () => resolve()
    req.onblocked = () => resolve()
  })
}

describe('storage/db', () => {
  beforeEach(async () => {
    await clearStorage()
  })

  it('persists sessions sorted newest-first and deletes cleanly', async () => {
    const older = createManualSession({
      sides: 'L',
      totalMinutes: 10,
      endedAt: 1_700_000_000_000,
    })
    const newer = createManualSession({
      sides: 'R',
      totalMinutes: 15,
      endedAt: 1_700_005_000_000,
    })

    await saveSession(older)
    await saveSession(newer)

    const loaded = await loadInitialState()
    expect(loaded.sessions.map((s) => s.id)).toEqual([newer.id, older.id])

    await deleteSession(newer.id)
    const afterDelete = await loadInitialState()
    expect(afterDelete.sessions.map((s) => s.id)).toEqual([older.id])
  })

  it('recovers active session from localStorage mirror if IDB write was missed', async () => {
    const active = startNewSession('R', 1_700_010_000_000)
    localStorage.setItem('nuzzle:activeSession', JSON.stringify(active))

    const loaded = await loadInitialState()
    expect(loaded.activeSession?.id).toBe(active.id)
    expect(loaded.activeSession?.segments[0].side).toBe('R')

    await clearActiveSession()
    const afterClear = await loadInitialState()
    expect(afterClear.activeSession).toBeNull()
  })

  it('drops stale active mirror when session already finished in IndexedDB', async () => {
    const active = startNewSession('L', 1_700_020_000_000)
    await saveActiveSession(active)
    await saveSession({
      id: active.id,
      startedAt: active.startedAt,
      endedAt: active.startedAt + 600_000,
      segments: [{ side: 'L', startedAt: active.startedAt, endedAt: active.startedAt + 600_000 }],
    })

    const loaded = await loadInitialState()
    expect(loaded.activeSession).toBeNull()
    expect(loaded.sessions).toHaveLength(1)
  })

  it('persists settings and validates backup JSON roundtrips', async () => {
    await saveSettings({ theme: 'dark', nextSideRule: 'opposite-last' })
    const s1 = createManualSession({
      sides: 'LR',
      totalMinutes: 20,
      endedAt: 1_700_030_000_000,
    })
    await replaceAllSessions([s1])

    const state = await loadInitialState()
    expect(state.settings).toEqual({ theme: 'dark', nextSideRule: 'opposite-last' })

    const raw = createBackupJson(state.sessions, state.settings)
    const parsed = parseBackupJson(raw)
    expect(parsed.sessions).toHaveLength(1)
    expect(parsed.settings?.theme).toBe('dark')

    expect(() => parseBackupJson('not json')).toThrow(/valid JSON/i)
    expect(() => parseBackupJson('{}')).toThrow(/missing feeding sessions/i)
  })
})
