import { useState } from 'react'
import type { Side, TrackingMode } from '../types/feeding'
import {
  applyTimeInputToReference,
  toTimeInputValue,
} from '../domain/feedingLogic'
import { BottomSheet } from './BottomSheet'

interface LogPastSheetProps {
  trackingMode: TrackingMode
  suggestedNextSide: Side | null
  now: number
  onSave: (input: {
    sides: 'L' | 'R' | 'LR' | 'RL'
    totalMinutes: number
    endedAt: number
  }) => void
  onSaveQuick: (input: { side: Side; startedAt: number }) => void
  onClose: () => void
}

type SideChoice = 'L' | 'R' | 'LR' | 'RL'
type WhenPreset = 0 | 30 | 60 | 120 | 'custom'
type QuickWhenPreset = 10 | 20 | 30 | 60 | 'custom'

const SIDE_OPTIONS: { value: SideChoice; label: string }[] = [
  { value: 'L', label: 'Left' },
  { value: 'R', label: 'Right' },
  { value: 'LR', label: 'L → R' },
  { value: 'RL', label: 'R → L' },
]

const QUICK_SIDE_OPTIONS: { value: Side; label: string }[] = [
  { value: 'L', label: 'Left' },
  { value: 'R', label: 'Right' },
]

const DURATION_OPTIONS = [5, 10, 15, 20, 30]

const WHEN_OPTIONS: { value: WhenPreset; label: string }[] = [
  { value: 0, label: 'Just ended' },
  { value: 30, label: '30m ago' },
  { value: 60, label: '1h ago' },
  { value: 120, label: '2h ago' },
  { value: 'custom', label: 'Custom' },
]

const QUICK_WHEN_OPTIONS: { value: QuickWhenPreset; label: string }[] = [
  { value: 10, label: '10m ago' },
  { value: 20, label: '20m ago' },
  { value: 30, label: '30m ago' },
  { value: 60, label: '1h ago' },
  { value: 'custom', label: 'Custom' },
]

export function LogPastSheet({
  trackingMode,
  suggestedNextSide,
  now,
  onSave,
  onSaveQuick,
  onClose,
}: LogPastSheetProps) {
  const [sides, setSides] = useState<SideChoice>(suggestedNextSide ?? 'L')
  const [totalMinutes, setTotalMinutes] = useState<number>(15)
  const [when, setWhen] = useState<WhenPreset>(0)
  const [customTimeStr, setCustomTimeStr] = useState<string>(() =>
    toTimeInputValue(now),
  )

  const [quickSide, setQuickSide] = useState<Side>(suggestedNextSide ?? 'L')
  const [quickWhen, setQuickWhen] = useState<QuickWhenPreset>(10)
  const [quickCustomTimeStr, setQuickCustomTimeStr] = useState<string>(() =>
    toTimeInputValue(now),
  )

  const handleAdd = () => {
    let endedAt = now
    if (when === 'custom') {
      const parsed = applyTimeInputToReference(customTimeStr, now, now)
      if (parsed !== null) {
        endedAt = parsed
      }
    } else {
      endedAt = now - when * 60_000
    }

    onSave({ sides, totalMinutes, endedAt })
    onClose()
  }

  const handleAddQuick = () => {
    let startedAt = now - 10 * 60_000
    if (quickWhen === 'custom') {
      const parsed = applyTimeInputToReference(quickCustomTimeStr, now, now)
      if (parsed !== null) {
        startedAt = parsed
      }
    } else {
      startedAt = now - quickWhen * 60_000
    }

    onSaveQuick({ side: quickSide, startedAt })
    onClose()
  }

  if (trackingMode === 'quick') {
    return (
      <BottomSheet title="Log Missed Feeding" onClose={onClose}>
        <div className="field-label">Side started</div>
        <div className="chip-row">
          {QUICK_SIDE_OPTIONS.map((opt) => {
            const isSelected = quickSide === opt.value
            const selClass = !isSelected
              ? ''
              : opt.value === 'R'
                ? 'selected-R'
                : 'selected-L'
            return (
              <button
                key={opt.value}
                type="button"
                className={`chip-btn ${selClass}`}
                onClick={() => setQuickSide(opt.value)}
              >
                {opt.label}
              </button>
            )
          })}
        </div>

        <div className="field-label">When it started</div>
        <div className="chip-row">
          {QUICK_WHEN_OPTIONS.map((opt) => (
            <button
              key={String(opt.value)}
              type="button"
              className={`chip-btn ${quickWhen === opt.value ? 'selected' : ''}`}
              onClick={() => setQuickWhen(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {quickWhen === 'custom' && (
          <div className="time-input-row" style={{ marginTop: 10 }}>
            <span>Started at</span>
            <input
              type="time"
              className="time-input"
              aria-label="Custom start time"
              value={quickCustomTimeStr}
              onChange={(e) => setQuickCustomTimeStr(e.target.value)}
            />
          </div>
        )}

        <button
          type="button"
          className="sheet-primary-btn"
          onClick={handleAddQuick}
        >
          Add to Log
        </button>
      </BottomSheet>
    )
  }

  return (
    <BottomSheet title="Log Missed Feeding" onClose={onClose}>
      <div className="field-label">Side</div>
      <div className="chip-row">
        {SIDE_OPTIONS.map((opt) => {
          const isSelected = sides === opt.value
          const selClass = !isSelected
            ? ''
            : opt.value.startsWith('R')
              ? 'selected-R'
              : 'selected-L'
          return (
            <button
              key={opt.value}
              type="button"
              className={`chip-btn ${selClass}`}
              onClick={() => setSides(opt.value)}
            >
              {opt.label}
            </button>
          )
        })}
      </div>

      <div className="field-label">Total duration</div>
      <div className="chip-row">
        {DURATION_OPTIONS.map((m) => (
          <button
            key={m}
            type="button"
            className={`chip-btn ${totalMinutes === m ? 'selected' : ''}`}
            onClick={() => setTotalMinutes(m)}
          >
            {m}m
          </button>
        ))}
      </div>

      <div className="field-label">When it ended</div>
      <div className="chip-row">
        {WHEN_OPTIONS.map((opt) => (
          <button
            key={String(opt.value)}
            type="button"
            className={`chip-btn ${when === opt.value ? 'selected' : ''}`}
            onClick={() => setWhen(opt.value)}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {when === 'custom' && (
        <div className="time-input-row" style={{ marginTop: 10 }}>
          <span>Ended at</span>
          <input
            type="time"
            className="time-input"
            aria-label="Custom end time"
            value={customTimeStr}
            onChange={(e) => setCustomTimeStr(e.target.value)}
          />
        </div>
      )}

      <button type="button" className="sheet-primary-btn" onClick={handleAdd}>
        Add to Log
      </button>
    </BottomSheet>
  )
}
