import { describe, expect, it } from 'vitest'
import {
  adjustActiveStartTime,
  computeSuggestedNextSide,
  createManualSession,
  finishActiveSession,
  finishWithCustomEndTime,
  finishWithOverrideDuration,
  formatDurationShort,
  formatTimer,
  getActiveDurations,
  getSessionSummary,
  groupSessionsByDay,
  reopenSessionAsActive,
  startNewSession,
  switchActiveSide,
  updateSession,
} from '../domain/feedingLogic'

describe('feedingLogic', () => {
  it('supports 1-tap start, side switching, finish, and undo reopen', () => {
    const t0 = 1_700_000_000_000
    const active1 = startNewSession('L', t0)
    expect(active1.segments).toEqual([{ side: 'L', startedAt: t0, endedAt: null }])

    // Tapping the same side is a no-op
    expect(switchActiveSide(active1, 'L', t0 + 5_000)).toBe(active1)

    // Switch to Right after 10 minutes
    const tSwitch = t0 + 10 * 60_000
    const active2 = switchActiveSide(active1, 'R', tSwitch)
    expect(active2.segments).toEqual([
      { side: 'L', startedAt: t0, endedAt: tSwitch },
      { side: 'R', startedAt: tSwitch, endedAt: null },
    ])

    const durations = getActiveDurations(active2, tSwitch + 5 * 60_000)
    expect(durations.currentSide).toBe('R')
    expect(durations.currentSideMs).toBe(5 * 60_000)
    expect(durations.totalMs).toBe(15 * 60_000)
    expect(durations.hasMultipleSegments).toBe(true)

    const tEnd = tSwitch + 7 * 60_000
    const finished = finishActiveSession(active2, tEnd)
    expect(finished.endedAt).toBe(tEnd)
    expect(finished.segments[1].endedAt).toBe(tEnd)

    const summary = getSessionSummary(finished)
    expect(summary.totalMinutes).toBe(17)
    expect(summary.bySideMinutes).toEqual({ L: 10, R: 7 })
    expect(summary.sideSequence).toEqual(['L', 'R'])

    const reopened = reopenSessionAsActive(finished, tEnd + 3_000)
    expect(reopened.id).toBe(finished.id)
    expect(reopened.segments[0].endedAt).toBe(tSwitch)
    expect(reopened.segments[1].endedAt).toBeNull()
  })

  it('implements IBCLC alternate-start vs opposite-last side cues', () => {
    expect(computeSuggestedNextSide([])).toBeNull()

    const singleLeft = createManualSession({
      sides: 'L',
      totalMinutes: 12,
      endedAt: 1_700_001_000_000,
    })
    expect(computeSuggestedNextSide([singleLeft], 'alternate-start')).toBe('R')
    expect(computeSuggestedNextSide([singleLeft], 'opposite-last')).toBe('R')

    const leftThenRight = createManualSession({
      sides: 'LR',
      totalMinutes: 18,
      endedAt: 1_700_002_000_000,
    })
    // Started on L, finished on R -> alternate-start recommends R; opposite-last recommends L
    expect(computeSuggestedNextSide([leftThenRight, singleLeft], 'alternate-start')).toBe('R')
    expect(computeSuggestedNextSide([leftThenRight, singleLeft], 'opposite-last')).toBe('L')
  })

  it('handles forgot-to-end duration override and custom end time', () => {
    const t0 = 1_700_000_000_000
    const active = startNewSession('L', t0)
    const now = t0 + 55 * 60_000

    const adjusted = finishWithOverrideDuration(active, 15, now)
    expect(adjusted.startedAt).toBe(t0)
    expect(adjusted.endedAt).toBe(t0 + 15 * 60_000)
    expect(getSessionSummary(adjusted).totalMinutes).toBe(15)

    // Custom end time clamps to at least 1m after start
    const custom = finishWithCustomEndTime(active, t0 + 22 * 60_000)
    expect(custom.endedAt).toBe(t0 + 22 * 60_000)
  })

  it('nudges active start time and edits past sessions cleanly', () => {
    const t0 = 1_700_000_000_000
    const active = startNewSession('R', t0)
    const nudged = adjustActiveStartTime(active, t0 - 5 * 60_000, t0 + 60_000)
    expect(nudged.startedAt).toBe(t0 - 5 * 60_000)
    expect(nudged.segments[0].startedAt).toBe(t0 - 5 * 60_000)

    const session = createManualSession({
      sides: 'RL',
      totalMinutes: 15,
      endedAt: t0 + 15 * 60_000,
    })
    expect(session.segments).toHaveLength(2)
    expect(getSessionSummary(session).bySideMinutes).toEqual({ R: 8, L: 7 })

    const updated = updateSession(session, t0, [
      { side: 'R', minutes: 10 },
      { side: 'L', minutes: 12 },
    ])
    expect(updated.endedAt).toBe(t0 + 22 * 60_000)
    expect(getSessionSummary(updated).totalMinutes).toBe(22)
  })

  it('groups sessions by Today and Yesterday and formats durations', () => {
    const now = new Date(2026, 11, 12, 15, 30).getTime()
    const todayFeed = createManualSession({
      sides: 'L',
      totalMinutes: 14,
      endedAt: new Date(2026, 11, 12, 13, 0).getTime(),
    })
    const yesterdayFeed = createManualSession({
      sides: 'R',
      totalMinutes: 12,
      endedAt: new Date(2026, 11, 11, 21, 0).getTime(),
    })

    const groups = groupSessionsByDay([yesterdayFeed, todayFeed], now)
    expect(groups.map((g) => g.label)).toEqual(['Today', 'Yesterday'])
    expect(formatTimer(8 * 60_000 + 42_000)).toBe('08:42')
    expect(formatTimer(3665_000)).toBe('1:01:05')
    expect(formatDurationShort(30_000)).toBe('< 1m')
    expect(formatDurationShort(18 * 60_000)).toBe('18m')
    expect(formatDurationShort(75 * 60_000)).toBe('1h 15m')
  })
})
