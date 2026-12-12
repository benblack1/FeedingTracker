import { useState } from 'react'
import type { ActiveSession } from '../types/feeding'
import {
  applyTimeInputToReference,
  toTimeInputValue,
} from '../domain/feedingLogic'
import { BottomSheet } from './BottomSheet'

interface AdjustStartSheetProps {
  activeSession: ActiveSession
  now: number
  onSaveStartTime: (newStartMs: number) => void
  onClose: () => void
}

const NUDGE_MINUTES = [2, 5, 10, 15]

export function AdjustStartSheet({
  activeSession,
  now,
  onSaveStartTime,
  onClose,
}: AdjustStartSheetProps) {
  const [timeStr, setTimeStr] = useState<string>(() =>
    toTimeInputValue(activeSession.startedAt),
  )

  const handleNudge = (minsEarlier: number) => {
    const newStart = activeSession.startedAt - minsEarlier * 60_000
    onSaveStartTime(newStart)
    onClose()
  }

  const handleSaveTime = () => {
    const maxAllowed = activeSession.segments[0]?.endedAt ?? now
    const parsed = applyTimeInputToReference(
      timeStr,
      activeSession.startedAt,
      maxAllowed,
    )
    if (parsed !== null) {
      onSaveStartTime(Math.min(parsed, maxAllowed))
    }
    onClose()
  }

  return (
    <BottomSheet title="Started earlier?" onClose={onClose}>
      <p className="sheet-desc">
        Nudge the start time earlier if baby latched before you tapped start:
      </p>

      <div className="field-label">Quick add missed minutes</div>
      <div className="chip-row">
        {NUDGE_MINUTES.map((m) => (
          <button
            key={m}
            type="button"
            className="chip-btn"
            onClick={() => handleNudge(m)}
          >
            +{m} min
          </button>
        ))}
      </div>

      <div className="field-label">Exact start time</div>
      <div className="time-input-row">
        <span>Started at</span>
        <input
          type="time"
          className="time-input"
          aria-label="Start time"
          value={timeStr}
          onChange={(e) => setTimeStr(e.target.value)}
        />
      </div>

      <button
        type="button"
        className="sheet-primary-btn"
        onClick={handleSaveTime}
      >
        Update Start Time
      </button>
    </BottomSheet>
  )
}
