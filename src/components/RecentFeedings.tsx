import { useState } from 'react'
import type { FeedingSession } from '../types/feeding'
import {
  formatDurationShort,
  formatRelativeAgo,
  formatTimeOfDay,
  getSessionSummary,
  groupSessionsByDay,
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
  const visibleSessions = showAll ? sessions : sessions.slice(0, INITIAL_LIMIT)
  const groups = groupSessionsByDay(visibleSessions, now)
  const hasMore = sessions.length > INITIAL_LIMIT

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
          {groups.map((group) => (
            <div key={group.dateKey} className="day-group">
              <div className="day-label">{group.label}</div>
              <div className="log-list">
                {group.sessions.map((session) => {
                  const summary = getSessionSummary(session)
                  const ago = formatRelativeAgo(session.startedAt, now)
                  const isQuick = Boolean(session.quickLog)
                  const startSideLabel =
                    session.segments[0]?.side === 'R' ? 'Right side' : 'Left side'
                  const segParts = isQuick
                    ? []
                    : session.segments.map((seg) => {
                        const mins = Math.max(
                          1,
                          Math.round(((seg.endedAt ?? session.endedAt) - seg.startedAt) / 60_000),
                        )
                        return `${seg.side} ${mins}m`
                      })
                  const detailText = isQuick
                    ? `${ago} · Started ${session.segments[0]?.side === 'R' ? 'Right' : 'Left'}`
                    : segParts.length > 1
                      ? `${ago} · ${segParts.join(' · ')}`
                      : `${ago} · ${startSideLabel}`

                  return (
                    <button
                      key={session.id}
                      type="button"
                      className="log-row"
                      onClick={() => onSelectSession(session)}
                    >
                      <div className="log-row-left">
                        <div className="side-pills" aria-hidden="true">
                          {summary.sideSequence.map((s, idx) => (
                            <span key={`${s}-${idx}`} className="side-pills">
                              {idx > 0 && <span className="pill-arrow">→</span>}
                              <span className={`side-pill ${s}`}>{s}</span>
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
                  )
                })}
              </div>
            </div>
          ))}

          {hasMore && (
            <button
              type="button"
              className="show-more-btn"
              onClick={() => setShowAll((prev) => !prev)}
            >
              {showAll
                ? 'Show fewer'
                : `Show all ${sessions.length} feedings`}
            </button>
          )}
        </>
      )}
    </section>
  )
}
