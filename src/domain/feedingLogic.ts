import type {
  ActiveSession,
  FeedingSegment,
  FeedingSession,
  NextSideRule,
  Side,
} from '../types/feeding'

export const LONG_SESSION_THRESHOLD_MS = 45 * 60 * 1000

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `feed-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function oppositeSide(side: Side): Side {
  return side === 'L' ? 'R' : 'L'
}

export function getActiveCurrentSide(active: ActiveSession): Side {
  const last = active.segments[active.segments.length - 1]
  return last ? last.side : 'L'
}

export function startNewSession(side: Side, now = Date.now()): ActiveSession {
  return {
    id: generateId(),
    startedAt: now,
    updatedAt: now,
    segments: [{ side, startedAt: now, endedAt: null }],
  }
}

export function createQuickSession(
  side: Side,
  startedAt = Date.now(),
): FeedingSession {
  return {
    id: generateId(),
    startedAt,
    endedAt: startedAt,
    segments: [{ side, startedAt, endedAt: startedAt }],
    quickLog: true,
  }
}

export function updateQuickSession(
  session: FeedingSession,
  updatedStartAt: number,
  side: Side,
): FeedingSession {
  return {
    ...session,
    startedAt: updatedStartAt,
    endedAt: updatedStartAt,
    segments: [{ side, startedAt: updatedStartAt, endedAt: updatedStartAt }],
    quickLog: true,
  }
}

export function convertActiveToQuickSession(
  active: ActiveSession,
): FeedingSession {
  const side = active.segments[0]?.side ?? 'L'
  return {
    id: active.id,
    startedAt: active.startedAt,
    endedAt: active.startedAt,
    segments: [{ side, startedAt: active.startedAt, endedAt: active.startedAt }],
    quickLog: true,
  }
}

export function switchActiveSide(
  active: ActiveSession,
  nextSide: Side,
  now = Date.now(),
): ActiveSession {
  const lastIndex = active.segments.length - 1
  const current = active.segments[lastIndex]
  if (!current || current.side === nextSide) {
    return active
  }

  const safeNow = Math.max(current.startedAt, now)
  const nextSegments: FeedingSegment[] = active.segments.map((seg, idx) =>
    idx === lastIndex ? { ...seg, endedAt: safeNow } : seg,
  )
  nextSegments.push({ side: nextSide, startedAt: safeNow, endedAt: null })

  return {
    ...active,
    updatedAt: safeNow,
    segments: nextSegments,
  }
}

export function finishActiveSession(
  active: ActiveSession,
  now = Date.now(),
): FeedingSession {
  const lastIndex = active.segments.length - 1
  const lastSeg = active.segments[lastIndex]
  const safeEnd = lastSeg ? Math.max(lastSeg.startedAt + 1000, now) : Math.max(active.startedAt + 1000, now)

  const segments: FeedingSegment[] = active.segments.map((seg, idx) =>
    idx === lastIndex ? { ...seg, endedAt: safeEnd } : { ...seg, endedAt: seg.endedAt ?? safeEnd },
  )

  return {
    id: active.id,
    startedAt: active.startedAt,
    endedAt: safeEnd,
    segments,
  }
}

export function reopenSessionAsActive(
  session: FeedingSession,
  now = Date.now(),
): ActiveSession {
  const lastIndex = session.segments.length - 1
  const segments: FeedingSegment[] = session.segments.map((seg, idx) =>
    idx === lastIndex ? { ...seg, endedAt: null } : { ...seg },
  )
  return {
    id: session.id,
    startedAt: session.startedAt,
    updatedAt: now,
    segments,
  }
}

export function finishWithOverrideDuration(
  active: ActiveSession,
  lastSegmentMinutes: number,
  now = Date.now(),
): FeedingSession {
  const mins = Math.max(1, Math.round(lastSegmentMinutes))
  const durationMs = mins * 60 * 1000
  const lastIndex = active.segments.length - 1
  const segments = active.segments.map((seg) => ({ ...seg }))
  const lastSeg = segments[lastIndex]

  if (!lastSeg) {
    return finishActiveSession(active, now)
  }

  const targetEnd = lastSeg.startedAt + durationMs
  if (targetEnd <= now) {
    lastSeg.endedAt = targetEnd
    return {
      id: active.id,
      startedAt: active.startedAt,
      endedAt: targetEnd,
      segments,
    }
  }

  // If requested duration exceeds elapsed time since last segment began,
  // anchor end at `now` and backdate start while respecting prior segments.
  const prevSeg = lastIndex > 0 ? segments[lastIndex - 1] : null
  const minStart = prevSeg?.endedAt ?? 0
  const adjustedStart = Math.max(minStart, now - durationMs)
  lastSeg.startedAt = adjustedStart
  lastSeg.endedAt = Math.max(adjustedStart + 1000, now)

  return {
    id: active.id,
    startedAt: lastIndex === 0 ? adjustedStart : active.startedAt,
    endedAt: lastSeg.endedAt,
    segments,
  }
}

export function finishWithCustomEndTime(
  active: ActiveSession,
  customEndMs: number,
): FeedingSession {
  const lastIndex = active.segments.length - 1
  const segments = active.segments.map((seg) => ({ ...seg }))
  const lastSeg = segments[lastIndex]

  if (!lastSeg) {
    return finishActiveSession(active, customEndMs)
  }

  const validEnd = Math.max(lastSeg.startedAt + 60_000, customEndMs)
  lastSeg.endedAt = validEnd

  return {
    id: active.id,
    startedAt: active.startedAt,
    endedAt: validEnd,
    segments,
  }
}

export function adjustActiveStartTime(
  active: ActiveSession,
  newStartedAt: number,
  now = Date.now(),
): ActiveSession {
  if (active.segments.length === 0) return active
  const firstEnd = active.segments[0].endedAt ?? now
  const clampedStart = Math.min(newStartedAt, firstEnd)
  const segments = active.segments.map((seg, idx) =>
    idx === 0 ? { ...seg, startedAt: clampedStart } : seg,
  )

  return {
    ...active,
    startedAt: clampedStart,
    updatedAt: now,
    segments,
  }
}

export function createManualSession(input: {
  sides: 'L' | 'R' | 'LR' | 'RL'
  totalMinutes: number
  endedAt: number
}): FeedingSession {
  const mins = Math.max(1, Math.round(input.totalMinutes))
  const totalMs = mins * 60 * 1000
  const endedAt = input.endedAt
  const startedAt = endedAt - totalMs

  let segments: FeedingSegment[]
  if (input.sides === 'L' || input.sides === 'R') {
    segments = [{ side: input.sides, startedAt, endedAt }]
  } else {
    const firstSide: Side = input.sides === 'LR' ? 'L' : 'R'
    const secondSide: Side = oppositeSide(firstSide)
    const effectiveTotal = Math.max(2, mins)
    const firstMins = Math.ceil(effectiveTotal / 2)
    const secondMins = effectiveTotal - firstMins
    const realStart = endedAt - effectiveTotal * 60 * 1000
    const splitAt = realStart + firstMins * 60 * 1000
    segments = [
      { side: firstSide, startedAt: realStart, endedAt: splitAt },
      { side: secondSide, startedAt: splitAt, endedAt },
    ]
    return {
      id: generateId(),
      startedAt: realStart,
      endedAt: splitAt + secondMins * 60 * 1000,
      segments,
    }
  }

  return {
    id: generateId(),
    startedAt,
    endedAt,
    segments,
  }
}

export function updateSession(
  session: FeedingSession,
  updatedStartAt: number,
  sideDurations: { side: Side; minutes: number }[],
): FeedingSession {
  const cleanDurations = sideDurations.filter((d) => d.minutes > 0)
  const items = cleanDurations.length > 0 ? cleanDurations : [{ side: 'L' as Side, minutes: 1 }]

  let cursor = updatedStartAt
  const segments: FeedingSegment[] = items.map((item) => {
    const mins = Math.max(1, Math.round(item.minutes))
    const segStart = cursor
    const segEnd = segStart + mins * 60 * 1000
    cursor = segEnd
    return {
      side: item.side,
      startedAt: segStart,
      endedAt: segEnd,
    }
  })

  return {
    ...session,
    startedAt: updatedStartAt,
    endedAt: cursor,
    segments,
  }
}

export function getActiveDurations(active: ActiveSession, now = Date.now()) {
  const bySideMs: Record<Side, number> = { L: 0, R: 0 }
  let totalMs = 0
  let currentSideMs = 0
  const lastIndex = active.segments.length - 1

  active.segments.forEach((seg, idx) => {
    const end = seg.endedAt ?? now
    const ms = Math.max(0, end - seg.startedAt)
    totalMs += ms
    bySideMs[seg.side] += ms
    if (idx === lastIndex) {
      currentSideMs = ms
    }
  })

  return {
    currentSide: getActiveCurrentSide(active),
    currentSideMs,
    totalMs,
    bySideMs,
    hasMultipleSegments: active.segments.length > 1,
  }
}

export function getSessionSummary(session: FeedingSession) {
  const bySideMs: Record<Side, number> = { L: 0, R: 0 }
  const sideSequence: Side[] = []
  let totalMs = 0

  for (const seg of session.segments) {
    const end = seg.endedAt ?? session.endedAt
    const ms = Math.max(0, end - seg.startedAt)
    totalMs += ms
    bySideMs[seg.side] += ms
    if (sideSequence[sideSequence.length - 1] !== seg.side) {
      sideSequence.push(seg.side)
    }
  }

  return {
    totalMs,
    totalMinutes: Math.max(1, Math.round(totalMs / 60_000)),
    bySideMinutes: {
      L: bySideMs.L > 0 ? Math.max(1, Math.round(bySideMs.L / 60_000)) : 0,
      R: bySideMs.R > 0 ? Math.max(1, Math.round(bySideMs.R / 60_000)) : 0,
    },
    sideSequence,
  }
}

export function sortSessionsDesc(sessions: FeedingSession[]): FeedingSession[] {
  return [...sessions].sort((a, b) => b.startedAt - a.startedAt)
}

export function computeSuggestedNextSide(
  sessions: FeedingSession[],
  rule: NextSideRule = 'alternate-start',
): Side | null {
  if (sessions.length === 0) return null
  const latest = sessions.reduce((best, item) =>
    item.startedAt > best.startedAt ? item : best,
  )
  if (latest.segments.length === 0) return null

  if (rule === 'opposite-last') {
    const lastSeg = latest.segments[latest.segments.length - 1]
    return oppositeSide(lastSeg.side)
  }

  // IBCLC standard: alternate which side started the last feeding
  const firstSeg = latest.segments[0]
  return oppositeSide(firstSeg.side)
}

function toLocalDateKey(ms: number): string {
  const d = new Date(ms)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export interface DayGroup {
  dateKey: string
  label: string
  sessions: FeedingSession[]
}

export function groupSessionsByDay(
  sessions: FeedingSession[],
  now = Date.now(),
): DayGroup[] {
  const sorted = sortSessionsDesc(sessions)
  const todayKey = toLocalDateKey(now)
  const yesterdayDate = new Date(now)
  yesterdayDate.setDate(yesterdayDate.getDate() - 1)
  const yesterdayKey = toLocalDateKey(yesterdayDate.getTime())

  const groupsMap = new Map<string, DayGroup>()

  for (const session of sorted) {
    const key = toLocalDateKey(session.startedAt)
    let group = groupsMap.get(key)
    if (!group) {
      let label: string
      if (key === todayKey) {
        label = 'Today'
      } else if (key === yesterdayKey) {
        label = 'Yesterday'
      } else {
        label = new Intl.DateTimeFormat(undefined, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        }).format(new Date(session.startedAt))
      }
      group = { dateKey: key, label, sessions: [] }
      groupsMap.set(key, group)
    }
    group.sessions.push(session)
  }

  return Array.from(groupsMap.values())
}

export function formatTimer(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function formatDurationShort(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000))
  if (totalSec < 60) return '< 1m'
  const totalMins = Math.round(ms / 60_000)
  const hours = Math.floor(totalMins / 60)
  const mins = totalMins % 60
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`
  }
  return `${totalMins}m`
}

export function formatFeedingGap(ms: number): string {
  const safeMs = Math.max(0, ms)
  if (Math.round(safeMs / 1000) < 60) return '< 1m'
  const totalMins = Math.round(safeMs / 60_000)
  if (totalMins < 60) return `${totalMins}m`
  const totalHours = Math.floor(totalMins / 60)
  const remMins = totalMins % 60
  if (totalHours < 24) {
    return remMins > 0 ? `${totalHours}h ${remMins}m` : `${totalHours}h`
  }
  const days = Math.floor(totalHours / 24)
  const remHours = totalHours % 24
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`
}

export function formatTimeOfDay(ms: number): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ms))
}

export function formatRelativeAgo(ms: number, now = Date.now()): string {
  const diffMs = Math.max(0, now - ms)
  const diffMins = Math.floor(diffMs / 60_000)
  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m ago`
  const hours = Math.floor(diffMins / 60)
  const remMins = diffMins % 60
  if (hours < 24) {
    return remMins > 0 ? `${hours}h ${remMins}m ago` : `${hours}h ago`
  }
  const days = Math.floor(hours / 24)
  return days === 1 ? 'Yesterday' : `${days}d ago`
}

export function toTimeInputValue(ms: number): string {
  const d = new Date(ms)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

export function applyTimeInputToReference(
  timeValue: string,
  referenceMs: number,
  maxAllowedMs?: number,
): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(timeValue.trim())
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null

  const candidate = new Date(referenceMs)
  candidate.setHours(hours, minutes, 0, 0)
  let ms = candidate.getTime()

  // Handle midnight wrap (e.g., started at 11:50 PM, nudged around 12:05 AM)
  if (maxAllowedMs !== undefined && ms > maxAllowedMs + 60_000) {
    const prevDay = new Date(ms)
    prevDay.setDate(prevDay.getDate() - 1)
    ms = prevDay.getTime()
  }

  return ms
}
