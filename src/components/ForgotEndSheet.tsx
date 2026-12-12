import { useState } from 'react'
import type { ActiveSession } from '../types/feeding'
import {
  applyTimeInputToReference,
  toTimeInputValue,
} from '../domain/feedingLogic'
import { BottomSheet } from './BottomSheet'

interface ForgotEndSheetProps {
  activeSession: ActiveSession
  now: number
  onSaveDuration: (minutes: number) => void
  onSaveCustomEndTime: (endMs: number) => void
  onClose: () => void
}

const PRESET_MINUTES = [10, 15, 20, 25]

export function ForgotEndSheet({
  activeSession,
  now,
  onSaveDuration,
  onSaveCustomEndTime,
  onClose,
}: ForgotEndSheetProps) {
  const lastSeg = activeSession.segments[activeSession.segments.length - 1]
  const defaultEndMs = Math.min(now, (lastSeg?.startedAt ?? now) + 15 * 60_000)

  const [mode, setMode] = useState<'preset' | 'time'>('preset')
  const [selectedMinutes, setSelectedMinutes] = useState<number>(15)
  const [endTimeStr, setEndTimeStr] = useState<string>(() =>
    toTimeInputValue(defaultEndMs),
  )

  const handleSave = () => {
    if (mode === 'time') {
      const parsed = applyTimeInputToReference(endTimeStr, now, now)
      if (parsed !== null) {
        onSaveCustomEndTime(parsed)
        onClose()
        return
      }
    }
    onSaveDuration(selectedMinutes)
    onClose()
  }

  return (
    <BottomSheet title="Forgot to hit end?" onClose={onClose}>
      <p className="sheet-desc">
        Pick roughly how long this side lasted and we&apos;ll save &amp; close the feeding:
      </p>

      <div className="field-label">Quick duration</div>
      <div className="chip-row">
        {PRESET_MINUTES.map((mins) => (
          <button
            key={mins}
            type="button"
            className={`chip-btn ${mode === 'preset' && selectedMinutes === mins ? 'selected' : ''}`}
            onClick={() => {
              setMode('preset')
              setSelectedMinutes(mins)
            }}
          >
            {mins}m
          </button>
        ))}
      </div>

      <div className="field-label">Or exact end time</div>
      <div className="time-input-row">
        <span>Ended at</span>
        <input
          type="time"
          className="time-input"
          aria-label="Ended at time"
          value={endTimeStr}
          onChange={(e) => {
            setMode('time')
            setEndTimeStr(e.target.value)
          }}
        />
      </div>

      <button type="button" className="sheet-primary-btn" onClick={handleSave}>
        Save &amp; End
      </button>
      <button type="button" className="sheet-secondary-btn" onClick={onClose}>
        Keep Timer Running
      </button>
    </BottomSheet>
  )
}
