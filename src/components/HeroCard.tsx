import type {
  ActiveSession,
  FeedingSession,
  Side,
  TrackingMode,
} from '../types/feeding'
import {
  LONG_SESSION_THRESHOLD_MS,
  formatDurationShort,
  formatRelativeAgo,
  formatTimeOfDay,
  formatTimer,
  getActiveDurations,
  getSessionSummary,
} from '../domain/feedingLogic'

interface HeroCardProps {
  trackingMode: TrackingMode
  activeSession: ActiveSession | null
  lastSession: FeedingSession | null
  suggestedNextSide: Side | null
  now: number
  onOpenAdjustStart: () => void
  onOpenForgotEnd: () => void
}

export function HeroCard({
  trackingMode,
  activeSession,
  lastSession,
  suggestedNextSide,
  now,
  onOpenAdjustStart,
  onOpenForgotEnd,
}: HeroCardProps) {
  if (trackingMode === 'timer' && activeSession) {
    const { currentSide, currentSideMs, totalMs, bySideMs, hasMultipleSegments } =
      getActiveDurations(activeSession, now)
    const curLabel = currentSide === 'L' ? 'Left' : 'Right'
    const otherSide: Side = currentSide === 'L' ? 'R' : 'L'
    const otherLabel = otherSide === 'L' ? 'Left' : 'Right'
    const showLongBanner = totalMs >= LONG_SESSION_THRESHOLD_MS

    return (
      <section className="hero-card" aria-label="Active feeding timer">
        <div className="hero-eyebrow">Nursing · {curLabel} Side</div>
        <div className="timer-value" aria-live="off">
          {formatTimer(currentSideMs)}
        </div>
        <button
          type="button"
          className="timer-pill"
          onClick={onOpenAdjustStart}
          aria-label={`Started at ${formatTimeOfDay(activeSession.startedAt)}. Tap to adjust start time`}
        >
          <span className={`live-pulse ${currentSide}`} aria-hidden="true" />
          <span>
            {hasMultipleSegments
              ? `Total ${formatTimer(totalMs)} · ${otherLabel} ${formatDurationShort(bySideMs[otherSide])} · `
              : ''}
            Started {formatTimeOfDay(activeSession.startedAt)} ✎
          </span>
        </button>

        {showLongBanner && (
          <button
            type="button"
            className="whisper-banner"
            onClick={onOpenForgotEnd}
          >
            <span>
              Still nursing? Running {Math.floor(totalMs / 60_000)}m
            </span>
            <strong>Adjust ›</strong>
          </button>
        )}
      </section>
    )
  }

  if (!lastSession || !suggestedNextSide) {
    return (
      <section className="hero-card" aria-label="Feeding status">
        <div className="hero-eyebrow">Ready When You Are</div>
        <div className="hero-cue-row">
          {trackingMode === 'quick' ? 'Log a feeding' : 'Start a feeding'}
        </div>
        <p className="hero-sub">
          {trackingMode === 'quick'
            ? 'Tap Left or Right below — 1 tap logs side & time'
            : 'Tap Left or Right below — 1 tap to begin'}
        </p>
      </section>
    )
  }

  const nextName = suggestedNextSide === 'L' ? 'Left' : 'Right'

  if (lastSession.quickLog) {
    const lastSideName = lastSession.segments[0]?.side === 'R' ? 'Right' : 'Left'
    const ago = formatRelativeAgo(lastSession.startedAt, now)

    return (
      <section className="hero-card" aria-label="Suggested next side">
        <div className="hero-eyebrow">Suggested Next</div>
        <div className="hero-cue-row">
          <span className={`side-dot ${suggestedNextSide}`} aria-hidden="true" />
          <span>Start on {nextName}</span>
        </div>
        <p className="hero-sub">
          Last: Started {lastSideName} · {ago} ({formatTimeOfDay(lastSession.startedAt)})
        </p>
      </section>
    )
  }

  const summary = getSessionSummary(lastSession)
  const breakdown = lastSession.segments
    .map((seg) => {
      const dur = Math.max(1, Math.round(((seg.endedAt ?? lastSession.endedAt) - seg.startedAt) / 60_000))
      return `${seg.side} ${dur}m`
    })
    .join(' → ')
  const ago = formatRelativeAgo(lastSession.endedAt, now)

  return (
    <section className="hero-card" aria-label="Suggested next side">
      <div className="hero-eyebrow">Suggested Next</div>
      <div className="hero-cue-row">
        <span className={`side-dot ${suggestedNextSide}`} aria-hidden="true" />
        <span>Start on {nextName}</span>
      </div>
      <p className="hero-sub">
        Last: {breakdown || `${summary.totalMinutes}m`} · {ago}
      </p>
    </section>
  )
}
