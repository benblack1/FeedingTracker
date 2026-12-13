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
import {
  createManualSession,
  createQuickSession,
  startNewSession,
} from '../domain/feedingLogic'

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
    await saveSettings({
      theme: 'dark',
      nextSideRule: 'opposite-last',
      trackingMode: 'quick',
    })
    const s1 = createManualSession({
      sides: 'LR',
      totalMinutes: 20,
      endedAt: 1_700_030_000_000,
    })
    const q1 = createQuickSession('R', 1_700_040_000_000)
    await replaceAllSessions([s1, q1])

    const state = await loadInitialState()
    expect(state.settings).toEqual({
      theme: 'dark',
      nextSideRule: 'opposite-last',
      trackingMode: 'quick',
    })
    expect(state.sessions).toHaveLength(2)
    expect(state.sessions[0].quickLog).toBe(true)

    const raw = createBackupJson(state.sessions, state.settings)
    const parsed = parseBackupJson(raw)
    expect(parsed.sessions).toHaveLength(2)
    expect(parsed.sessions[0].quickLog).toBe(true)
    expect(parsed.settings).toEqual({
      theme: 'dark',
      nextSideRule: 'opposite-last',
      trackingMode: 'quick',
    })

    expect(() => parseBackupJson('not json')).toThrow(/valid JSON/i)
    expect(() => parseBackupJson('{}')).toThrow(/missing feeding sessions/i)
  })

  it('defaults trackingMode to timer for legacy settings without trackingMode', async () => {
    localStorage.setItem(
      'nuzzle:settings',
      JSON.stringify({ theme: 'light', nextSideRule: 'alternate-start' }),
    )
    const state = await loadInitialState()
    expect(state.settings).toEqual({
      theme: 'light',
      nextSideRule: 'alternate-start',
      trackingMode: 'timer',
    })

    const legacyBackup = JSON.stringify({
      version: 1,
      exportedAt: 1_700_050_000_000,
      sessions: [],
      settings: { theme: 'dark', nextSideRule: 'opposite-last' },
    })
    const parsed = parseBackupJson(legacyBackup)
    expect(parsed.settings).toEqual({
      theme: 'dark',
      nextSideRule: 'opposite-last',
      trackingMode: 'timer',
    })
  })
})
