import { Fragment, useState } from 'react'
import type { FeedingSession } from '../types/feeding'
import {
  formatDurationShort,
  formatFeedingGap,
  formatRelativeAgo,
  formatTimeOfDay,
  getSessionSummary,
  groupSessionsByDay,
  sortSessionsDesc,
} from '../domain/feedingLogic'

const INITIAL_LIMIT = 15

interface RecentFeedingsProps {
  sessions: FeedingSession[]
  now: number
  onSelectSession: (session: FeedingSession) => void
  onOpenLogPast: () => void
}

export function RecentFeedings({
  sessions,
  now,
  onSelectSession,
  onOpenLogPast,
}: RecentFeedingsProps) {
  const [showAll, setShowAll] = useState(false)
  const sortedSessions = sortSessionsDesc(sessions)
  const visibleSessions = showAll
    ? sortedSessions
    : sortedSessions.slice(0, INITIAL_LIMIT)
  const groups = groupSessionsByDay(visibleSessions, now)
  const hasMore = sortedSessions.length > INITIAL_LIMIT

  return (
    <section className="log-section" aria-label="Recent feedings">
      <div className="log-header">
        <h2 className="log-title">Recent Feedings</h2>
        <button
          type="button"
          className="log-add-btn"
          onClick={onOpenLogPast}
        >
          + Log past
        </button>
      </div>

      {sessions.length === 0 ? (
        <div className="empty-log">
          Your feedings will show up here so you always know which side came first.
        </div>
      ) : (
        <>
          {groups.map((group, groupIndex) => {
            const nextGroup =
              groupIndex < groups.length - 1 ? groups[groupIndex + 1] : null
            const lastInGroup = group.sessions[group.sessions.length - 1]
            const firstInNextGroup = nextGroup?.sessions[0]
            const crossDayGap =
              lastInGroup && firstInNextGroup
                ? formatFeedingGap(
                    lastInGroup.startedAt - firstInNextGroup.startedAt,
                  )
                : null

            return (
              <Fragment key={group.dateKey}>
                <div className="day-group">
                  <div className="day-label">{group.label}</div>
                  <div className="log-list">
                    {group.sessions.map((session, sessionIndex) => {
                      const summary = getSessionSummary(session)
                      const isLatest = groupIndex === 0 && sessionIndex === 0
                      const ago = isLatest
                        ? formatRelativeAgo(session.startedAt, now)
                        : null
                      const isQuick = Boolean(session.quickLog)
                      const startSideLabel =
                        session.segments[0]?.side === 'R'
                          ? 'Right side'
                          : 'Left side'
                      const segParts = isQuick
                        ? []
                        : session.segments.map((seg) => {
                            const mins = Math.max(
                              1,
                              Math.round(
                                ((seg.endedAt ?? session.endedAt) -
                                  seg.startedAt) /
                                  60_000,
                              ),
                            )
                            return `${seg.side} ${mins}m`
                          })

                      let detailText: string
                      if (isQuick) {
                        const sideLabel = `Started ${session.segments[0]?.side === 'R' ? 'Right' : 'Left'}`
                        detailText = ago ? `${ago} · ${sideLabel}` : sideLabel
                      } else if (segParts.length > 1) {
                        const segText = segParts.join(' · ')
                        detailText = ago ? `${ago} · ${segText}` : segText
                      } else {
                        detailText = ago
                          ? `${ago} · ${startSideLabel}`
                          : startSideLabel
                      }

                      const nextOlder =
                        sessionIndex < group.sessions.length - 1
                          ? group.sessions[sessionIndex + 1]
                          : null
                      const gapLabel = nextOlder
                        ? formatFeedingGap(
                            session.startedAt - nextOlder.startedAt,
                          )
                        : null

                      return (
                        <Fragment key={session.id}>
                          <button
                            type="button"
                            className="log-row"
                            onClick={() => onSelectSession(session)}
                          >
                            <div className="log-row-left">
                              <div className="side-pills" aria-hidden="true">
                                {summary.sideSequence.map((s, idx) => (
                                  <span
                                    key={`${s}-${idx}`}
                                    className="side-pills"
                                  >
                                    {idx > 0 && (
                                      <span className="pill-arrow">→</span>
                                    )}
                                    <span className={`side-pill ${s}`}>
                                      {s}
                                    </span>
                                  </span>
                                ))}
                              </div>
                              <div>
                                <div className="log-time">
                                  {formatTimeOfDay(session.startedAt)}
                                </div>
                                <div className="log-meta">{detailText}</div>
                              </div>
                            </div>

                            <div className="log-row-right">
                              {!isQuick && (
                                <span className="log-dur">
                                  {formatDurationShort(summary.totalMs)}
                                </span>
                              )}
                              <span className="log-chev" aria-hidden="true">
                                ›
                              </span>
                            </div>
                          </button>

                          {gapLabel && (
                            <div
                              className="log-gap"
                              aria-label={`${gapLabel} between feedings`}
                            >
                              <span>{gapLabel}</span>
                            </div>
                          )}
                        </Fragment>
                      )
                    })}
                  </div>
                </div>

                {crossDayGap && (
                  <div
                    className="log-gap cross-day"
                    aria-label={`${crossDayGap} between feedings`}
                  >
                    <span>{crossDayGap}</span>
                  </div>
                )}
              </Fragment>
            )
          })}

          {hasMore && (
            <button
              type="button"
              className="show-more-btn"
              onClick={() => setShowAll((prev) => !prev)}
            >
              {showAll
                ? 'Show fewer'
                : `Show all ${sortedSessions.length} feedings`}
            </button>
          )}
        </>
      )}
    </section>
  )
}
