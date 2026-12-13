import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import {
  DEFAULT_SETTINGS,
  type ActiveSession,
  type AppSettings,
  type BackupPayload,
  type FeedingSegment,
  type FeedingSession,
} from '../types/feeding'
import { sortSessionsDesc } from '../domain/feedingLogic'

const DB_NAME = 'nuzzle-db'
const DB_VERSION = 1

const LS_ACTIVE_KEY = 'nuzzle:activeSession'
const LS_SETTINGS_KEY = 'nuzzle:settings'

interface NuzzleDB extends DBSchema {
  sessions: {
    key: string
    value: FeedingSession
    indexes: { 'by-startedAt': number }
  }
  meta: {
    key: string
    value: ActiveSession | AppSettings
  }
}

let dbPromise: Promise<IDBPDatabase<NuzzleDB>> | null = null

function getDb(): Promise<IDBPDatabase<NuzzleDB>> {
  if (!dbPromise) {
    dbPromise = openDB<NuzzleDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('sessions')) {
          const store = db.createObjectStore('sessions', { keyPath: 'id' })
          store.createIndex('by-startedAt', 'startedAt')
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta')
        }
      },
      terminated() {
        dbPromise = null
      },
    })
  }
  return dbPromise
}

export async function resetDbConnectionForTests(): Promise<void> {
  if (dbPromise) {
    try {
      const db = await dbPromise
      db.close()
    } catch {
      // ignore close errors during test teardown
    }
    dbPromise = null
  }
}

function readLocalJson<T>(key: string): T | null {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

function writeLocalJson(key: string, value: unknown): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // QuotaExceededError or private browsing: IndexedDB still handles primary persistence
  }
}

function removeLocalKey(key: string): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.removeItem(key)
  } catch {
    // ignore
  }
}

function isValidSide(val: unknown): val is 'L' | 'R' {
  return val === 'L' || val === 'R'
}

function isValidSegment(val: unknown): val is FeedingSegment {
  if (!val || typeof val !== 'object') return false
  const seg = val as Record<string, unknown>
  return (
    isValidSide(seg.side) &&
    typeof seg.startedAt === 'number' &&
    Number.isFinite(seg.startedAt) &&
    (seg.endedAt === null ||
      (typeof seg.endedAt === 'number' && Number.isFinite(seg.endedAt)))
  )
}

function isValidActiveSession(val: unknown): val is ActiveSession {
  if (!val || typeof val !== 'object') return false
  const obj = val as Record<string, unknown>
  return (
    typeof obj.id === 'string' &&
    obj.id.length > 0 &&
    typeof obj.startedAt === 'number' &&
    Number.isFinite(obj.startedAt) &&
    typeof obj.updatedAt === 'number' &&
    Number.isFinite(obj.updatedAt) &&
    Array.isArray(obj.segments) &&
    obj.segments.length > 0 &&
    (obj.quickLog === undefined || typeof obj.quickLog === 'boolean') &&
    obj.segments.every(isValidSegment)
  )
}

function isValidCompletedSession(val: unknown): val is FeedingSession {
  if (!val || typeof val !== 'object') return false
  const obj = val as Record<string, unknown>
  return (
    typeof obj.id === 'string' &&
    obj.id.length > 0 &&
    typeof obj.startedAt === 'number' &&
    Number.isFinite(obj.startedAt) &&
    typeof obj.endedAt === 'number' &&
    Number.isFinite(obj.endedAt) &&
    Array.isArray(obj.segments) &&
    obj.segments.length > 0 &&
    (obj.quickLog === undefined || typeof obj.quickLog === 'boolean') &&
    obj.segments.every(
      (s) =>
        isValidSegment(s) &&
        typeof s.endedAt === 'number' &&
        Number.isFinite(s.endedAt),
    )
  )
}

function normalizeSettings(val: unknown): AppSettings {
  if (!val || typeof val !== 'object') return { ...DEFAULT_SETTINGS }
  const obj = val as Record<string, unknown>
  const theme =
    obj.theme === 'auto' || obj.theme === 'light' || obj.theme === 'dark'
      ? obj.theme
      : DEFAULT_SETTINGS.theme
  const nextSideRule =
    obj.nextSideRule === 'alternate-start' || obj.nextSideRule === 'opposite-last'
      ? obj.nextSideRule
      : DEFAULT_SETTINGS.nextSideRule
  const trackingMode =
    obj.trackingMode === 'timer' || obj.trackingMode === 'quick'
      ? obj.trackingMode
      : DEFAULT_SETTINGS.trackingMode
  return { theme, nextSideRule, trackingMode }
}

export async function loadInitialState(): Promise<{
  sessions: FeedingSession[]
  activeSession: ActiveSession | null
  settings: AppSettings
}> {
  const lsActiveRaw = readLocalJson<unknown>(LS_ACTIVE_KEY)
  const lsActive = isValidActiveSession(lsActiveRaw) ? lsActiveRaw : null
  const lsSettings = readLocalJson<unknown>(LS_SETTINGS_KEY)

  try {
    const db = await getDb()
    const [allSessions, idbActiveRaw, idbSettingsRaw] = await Promise.all([
      db.getAll('sessions'),
      db.get('meta', 'activeSession'),
      db.get('meta', 'settings'),
    ])

    const validSessions = sortSessionsDesc(
      allSessions.filter(isValidCompletedSession),
    )
    const completedIds = new Set(validSessions.map((s) => s.id))

    const idbActive = isValidActiveSession(idbActiveRaw) ? idbActiveRaw : null

    // Reconcile IndexedDB and synchronous localStorage mirror by newest updatedAt
    let activeSession: ActiveSession | null = null
    if (idbActive && lsActive) {
      activeSession =
        lsActive.updatedAt >= idbActive.updatedAt ? lsActive : idbActive
    } else {
      activeSession = lsActive ?? idbActive
    }

    // Drop stale active mirror if that session was already saved to completed sessions
    if (activeSession && completedIds.has(activeSession.id)) {
      activeSession = null
      removeLocalKey(LS_ACTIVE_KEY)
      await db.delete('meta', 'activeSession').catch(() => {})
    } else if (activeSession && !idbActive) {
      // Heal IndexedDB from localStorage crash-recovery mirror
      await db.put('meta', activeSession, 'activeSession').catch(() => {})
    }

    const settings = normalizeSettings(idbSettingsRaw ?? lsSettings)
    return { sessions: validSessions, activeSession, settings }
  } catch {
    return {
      sessions: [],
      activeSession: lsActive,
      settings: normalizeSettings(lsSettings),
    }
  }
}

export async function saveActiveSession(active: ActiveSession): Promise<void> {
  // Synchronous mirror guarantees recovery even if iOS kills WebKit immediately
  writeLocalJson(LS_ACTIVE_KEY, active)
  try {
    const db = await getDb()
    await db.put('meta', active, 'activeSession')
  } catch (err) {
    console.warn('Could not persist active session to IndexedDB:', err)
  }
}

export async function clearActiveSession(): Promise<void> {
  removeLocalKey(LS_ACTIVE_KEY)
  try {
    const db = await getDb()
    await db.delete('meta', 'activeSession')
  } catch (err) {
    console.warn('Could not clear active session in IndexedDB:', err)
  }
}

export async function saveSession(session: FeedingSession): Promise<void> {
  const db = await getDb()
  await db.put('sessions', session)
}

export async function deleteSession(id: string): Promise<void> {
  const db = await getDb()
  await db.delete('sessions', id)
}

export async function replaceAllSessions(
  sessions: FeedingSession[],
): Promise<void> {
  const db = await getDb()
  const tx = db.transaction('sessions', 'readwrite')
  await tx.store.clear()
  for (const session of sessions) {
    await tx.store.put(session)
  }
  await tx.done
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const normalized = normalizeSettings(settings)
  writeLocalJson(LS_SETTINGS_KEY, normalized)
  try {
    const db = await getDb()
    await db.put('meta', normalized, 'settings')
  } catch (err) {
    console.warn('Could not save settings to IndexedDB:', err)
  }
}

export type PersistenceStatus = 'granted' | 'best-effort' | 'unsupported'

export async function requestPersistentStorage(): Promise<PersistenceStatus> {
  try {
    if (
      typeof navigator === 'undefined' ||
      !navigator.storage ||
      typeof navigator.storage.persisted !== 'function'
    ) {
      return 'unsupported'
    }
    const already = await navigator.storage.persisted()
    if (already) return 'granted'
    if (typeof navigator.storage.persist === 'function') {
      const granted = await navigator.storage.persist()
      return granted ? 'granted' : 'best-effort'
    }
    return 'best-effort'
  } catch {
    return 'unsupported'
  }
}

export function createBackupJson(
  sessions: FeedingSession[],
  settings: AppSettings,
): string {
  const payload: BackupPayload = {
    version: 1,
    exportedAt: Date.now(),
    sessions: sortSessionsDesc(sessions),
    settings,
  }
  return JSON.stringify(payload, null, 2)
}

export function parseBackupJson(rawText: string): {
  sessions: FeedingSession[]
  settings?: AppSettings
} {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    throw new Error('File is not valid JSON.')
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid backup format.')
  }

  const obj = parsed as Record<string, unknown>
  if (!Array.isArray(obj.sessions)) {
    throw new Error('Backup file is missing feeding sessions.')
  }

  const validSessions: FeedingSession[] = []
  for (const item of obj.sessions) {
    if (!isValidCompletedSession(item)) {
      throw new Error('Backup contains an invalid feeding entry.')
    }
    validSessions.push(item)
  }

  return {
    sessions: sortSessionsDesc(validSessions),
    settings: obj.settings ? normalizeSettings(obj.settings) : undefined,
  }
}
