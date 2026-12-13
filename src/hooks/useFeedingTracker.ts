import { useCallback, useEffect, useRef, useState } from 'react'
import {
  DEFAULT_SETTINGS,
  type ActiveSession,
  type AppSettings,
  type FeedingSession,
  type Side,
} from '../types/feeding'
import {
  adjustActiveStartTime,
  computeSuggestedNextSide,
  convertActiveToQuickSession,
  createManualSession,
  createQuickSession,
  finishActiveSession,
  finishWithCustomEndTime,
  finishWithOverrideDuration,
  formatTimeOfDay,
  reopenSessionAsActive,
  sortSessionsDesc,
  startNewSession,
  switchActiveSide,
  updateQuickSession,
  updateSession,
} from '../domain/feedingLogic'
import {
  clearActiveSession,
  createBackupJson,
  deleteSession,
  loadInitialState,
  parseBackupJson,
  replaceAllSessions,
  requestPersistentStorage,
  saveActiveSession,
  saveSession,
  saveSettings,
  type PersistenceStatus,
} from '../storage/db'

export interface UndoState {
  session: FeedingSession
  label: string
  kind: 'reopen' | 'delete'
}

function getSystemDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function useFeedingTracker() {
  const [hydrated, setHydrated] = useState(false)
  const [sessions, setSessions] = useState<FeedingSession[]>([])
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null)
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [now, setNow] = useState<number>(() => Date.now())
  const [undoState, setUndoState] = useState<UndoState | null>(null)
  const [persistenceStatus, setPersistenceStatus] =
    useState<PersistenceStatus>('unsupported')
  const [systemDark, setSystemDark] = useState<boolean>(getSystemDark)

  const undoTimerRef = useRef<number | null>(null)
  const persistenceRequestedRef = useRef(false)
  const mutatedActiveBeforeHydrateRef = useRef(false)
  const mutatedSettingsBeforeHydrateRef = useRef(false)
  const activeSessionRef = useRef<ActiveSession | null>(null)
  activeSessionRef.current = activeSession

  const clearUndo = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current)
      undoTimerRef.current = null
    }
    setUndoState(null)
  }, [])

  const scheduleUndo = useCallback(
    (
      session: FeedingSession,
      label: string,
      kind: 'reopen' | 'delete' = 'reopen',
    ) => {
      clearUndo()
      setUndoState({ session, label, kind })
      undoTimerRef.current = window.setTimeout(() => {
        undoTimerRef.current = null
        setUndoState(null)
      }, 8000)
    },
    [clearUndo],
  )

  const ensurePersistentStorage = useCallback(async () => {
    if (persistenceRequestedRef.current) return
    persistenceRequestedRef.current = true
    const status = await requestPersistentStorage()
    setPersistenceStatus(status)
  }, [])

  // Initial hydration from IndexedDB + localStorage mirror
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const initial = await loadInitialState()
      if (cancelled) return
      setSessions((prev) => {
        if (prev.length === 0) return initial.sessions
        const byId = new Map<string, FeedingSession>()
        for (const s of initial.sessions) byId.set(s.id, s)
        for (const s of prev) byId.set(s.id, s)
        return sortSessionsDesc(Array.from(byId.values()))
      })
      if (!mutatedActiveBeforeHydrateRef.current) {
        setActiveSession(initial.activeSession)
      }
      if (!mutatedSettingsBeforeHydrateRef.current) {
        setSettings(initial.settings)
      }
      setNow(Date.now())
      setHydrated(true)

      if (initial.sessions.length > 0 || initial.activeSession) {
        void ensurePersistentStorage()
      }
    })()

    return () => {
      cancelled = true
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current)
      }
    }
  }, [ensurePersistentStorage])

  // Watch system prefers-color-scheme
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setSystemDark(mq.matches)
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    }
    return undefined
  }, [])

  const resolvedTheme: 'light' | 'dark' =
    settings.theme === 'auto' ? (systemDark ? 'dark' : 'light') : settings.theme

  // Sync DOM theme & iOS status bar theme-color meta
  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme
    const meta = document.getElementById('theme-color-meta')
    if (meta) {
      meta.setAttribute('content', resolvedTheme === 'dark' ? '#000000' : '#FAF7F2')
    }
  }, [resolvedTheme])

  // Wall-clock refresh while active + instant resync on iOS wake/visibilitychange
  useEffect(() => {
    const syncClock = () => setNow(Date.now())
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncClock()
      }
    }

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', syncClock)
    window.addEventListener('pageshow', syncClock)

    const intervalMs = activeSession ? 1000 : 30_000
    const id = window.setInterval(syncClock, intervalMs)

    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', syncClock)
      window.removeEventListener('pageshow', syncClock)
      window.clearInterval(id)
    }
  }, [activeSession])

  const startSide = useCallback(
    (side: Side) => {
      mutatedActiveBeforeHydrateRef.current = true
      clearUndo()
      const ts = Date.now()
      const next = startNewSession(side, ts)
      setNow(ts)
      setActiveSession(next)
      void saveActiveSession(next)
      void ensurePersistentStorage()
    },
    [clearUndo, ensurePersistentStorage],
  )

  const switchSide = useCallback(
    (side: Side) => {
      if (!activeSession) {
        startSide(side)
        return
      }
      const ts = Date.now()
      const updated = switchActiveSide(activeSession, side, ts)
      if (updated === activeSession) return
      setNow(ts)
      setActiveSession(updated)
      void saveActiveSession(updated)
    },
    [activeSession, startSide],
  )

  const finalizeSession = useCallback(
    (completed: FeedingSession, undoLabel: string) => {
      setActiveSession(null)
      setSessions((prev) => sortSessionsDesc([completed, ...prev]))
      scheduleUndo(completed, undoLabel, 'reopen')
      void clearActiveSession()
      void saveSession(completed)
    },
    [scheduleUndo],
  )

  const logQuickSide = useCallback(
    (side: Side) => {
      clearUndo()
      const ts = Date.now()
      const created = createQuickSession(side, ts)
      const sideName = side === 'L' ? 'Left' : 'Right'
      setNow(ts)
      setSessions((prev) => sortSessionsDesc([created, ...prev]))
      scheduleUndo(
        created,
        `Logged ${sideName} · ${formatTimeOfDay(ts)}`,
        'delete',
      )
      void saveSession(created)
      void ensurePersistentStorage()
    },
    [clearUndo, ensurePersistentStorage, scheduleUndo],
  )

  const endFeeding = useCallback(() => {
    if (!activeSession) return
    const ts = Date.now()
    const completed = finishActiveSession(activeSession, ts)
    const mins = Math.max(1, Math.round((completed.endedAt - completed.startedAt) / 60_000))
    setNow(ts)
    finalizeSession(completed, `Feeding saved (${mins}m)`)
  }, [activeSession, finalizeSession])

  const endWithOverrideMinutes = useCallback(
    (lastSideMinutes: number) => {
      if (!activeSession) return
      const ts = Date.now()
      const completed = finishWithOverrideDuration(activeSession, lastSideMinutes, ts)
      const mins = Math.max(1, Math.round((completed.endedAt - completed.startedAt) / 60_000))
      setNow(ts)
      finalizeSession(completed, `Feeding adjusted (${mins}m)`)
    },
    [activeSession, finalizeSession],
  )

  const endWithCustomTime = useCallback(
    (customEndMs: number) => {
      if (!activeSession) return
      const completed = finishWithCustomEndTime(activeSession, customEndMs)
      const mins = Math.max(1, Math.round((completed.endedAt - completed.startedAt) / 60_000))
      setNow(Date.now())
      finalizeSession(completed, `Feeding adjusted (${mins}m)`)
    },
    [activeSession, finalizeSession],
  )

  const undoEnd = useCallback(() => {
    if (!undoState) return
    const { session, kind } = undoState
    clearUndo()
    if (kind === 'delete') {
      setSessions((prev) => prev.filter((item) => item.id !== session.id))
      void deleteSession(session.id)
      return
    }
    const ts = Date.now()
    const restoredActive = reopenSessionAsActive(session, ts)
    setNow(ts)
    setSessions((prev) => prev.filter((item) => item.id !== session.id))
    setActiveSession(restoredActive)
    void deleteSession(session.id)
    void saveActiveSession(restoredActive)
  }, [clearUndo, undoState])

  const adjustStartTime = useCallback(
    (newStartMs: number) => {
      if (!activeSession) return
      const ts = Date.now()
      const updated = adjustActiveStartTime(activeSession, newStartMs, ts)
      setNow(ts)
      setActiveSession(updated)
      void saveActiveSession(updated)
    },
    [activeSession],
  )

  const logPastSession = useCallback(
    (input: { sides: 'L' | 'R' | 'LR' | 'RL'; totalMinutes: number; endedAt: number }) => {
      clearUndo()
      const created = createManualSession(input)
      setSessions((prev) => sortSessionsDesc([created, ...prev]))
      void saveSession(created)
      void ensurePersistentStorage()
    },
    [clearUndo, ensurePersistentStorage],
  )

  const logPastQuickSession = useCallback(
    (input: { side: Side; startedAt: number }) => {
      clearUndo()
      const created = createQuickSession(input.side, input.startedAt)
      setSessions((prev) => sortSessionsDesc([created, ...prev]))
      void saveSession(created)
      void ensurePersistentStorage()
    },
    [clearUndo, ensurePersistentStorage],
  )

  const editSession = useCallback(
    (
      sessionId: string,
      updatedStartAt: number,
      sideDurations: { side: Side; minutes: number }[],
    ) => {
      let updatedTarget: FeedingSession | null = null
      setSessions((prev) =>
        sortSessionsDesc(
          prev.map((item) => {
            if (item.id !== sessionId) return item
            updatedTarget = updateSession(item, updatedStartAt, sideDurations)
            return updatedTarget
          }),
        ),
      )
      if (updatedTarget) {
        void saveSession(updatedTarget)
      }
    },
    [],
  )

  const editQuickSession = useCallback(
    (sessionId: string, updatedStartAt: number, side: Side) => {
      const existing = sessions.find((item) => item.id === sessionId)
      if (!existing) return
      const updated = updateQuickSession(existing, updatedStartAt, side)
      setSessions((prev) =>
        sortSessionsDesc(
          prev.map((item) => (item.id === sessionId ? updated : item)),
        ),
      )
      void saveSession(updated)
    },
    [sessions],
  )

  const removeSession = useCallback(
    (sessionId: string) => {
      if (undoState?.session.id === sessionId) {
        clearUndo()
      }
      setSessions((prev) => prev.filter((item) => item.id !== sessionId))
      void deleteSession(sessionId)
    },
    [clearUndo, undoState],
  )

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    mutatedSettingsBeforeHydrateRef.current = true
    const currentActive = activeSessionRef.current
    if (partial.trackingMode === 'quick' && currentActive) {
      const converted = convertActiveToQuickSession(currentActive)
      mutatedActiveBeforeHydrateRef.current = true
      activeSessionRef.current = null
      setActiveSession(null)
      setSessions((prev) => {
        const withoutConverted = prev.filter((item) => item.id !== converted.id)
        return sortSessionsDesc([converted, ...withoutConverted])
      })
      void clearActiveSession()
      void saveSession(converted)
    }
    setSettings((prev) => {
      const next = { ...prev, ...partial }
      void saveSettings(next)
      return next
    })
  }, [])

  const toggleQuickTheme = useCallback(() => {
    const nextTheme = resolvedTheme === 'dark' ? 'light' : 'dark'
    updateSettings({ theme: nextTheme })
  }, [resolvedTheme, updateSettings])

  const exportBackup = useCallback(() => {
    return createBackupJson(sessions, settings)
  }, [sessions, settings])

  const importBackup = useCallback(
    async (rawText: string): Promise<number> => {
      const parsed = parseBackupJson(rawText)
      setSessions(parsed.sessions)
      await replaceAllSessions(parsed.sessions)
      if (parsed.settings) {
        setSettings(parsed.settings)
        await saveSettings(parsed.settings)
      }
      clearUndo()
      return parsed.sessions.length
    },
    [clearUndo],
  )

  const suggestedNextSide = computeSuggestedNextSide(sessions, settings.nextSideRule)

  return {
    hydrated,
    sessions,
    activeSession,
    settings,
    resolvedTheme,
    now,
    suggestedNextSide,
    undoState,
    persistenceStatus,
    startSide,
    switchSide,
    endFeeding,
    endWithOverrideMinutes,
    endWithCustomTime,
    undoEnd,
    adjustStartTime,
    logQuickSide,
    logPastSession,
    logPastQuickSession,
    editSession,
    editQuickSession,
    removeSession,
    updateSettings,
    toggleQuickTheme,
    exportBackup,
    importBackup,
  }
}
