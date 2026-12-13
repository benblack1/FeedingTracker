import { useState } from 'react'
import type { FeedingSession, Side } from '../types/feeding'
import {
  applyTimeInputToReference,
  formatTimeOfDay,
  oppositeSide,
  toTimeInputValue,
} from '../domain/feedingLogic'
import { BottomSheet } from './BottomSheet'

interface EditFeedingSheetProps {
  session: FeedingSession
  onSave: (
    sessionId: string,
    updatedStartAt: number,
    sideDurations: { side: Side; minutes: number }[],
  ) => void
  onSaveQuick: (
    sessionId: string,
    updatedStartAt: number,
    side: Side,
  ) => void
  onDelete: (sessionId: string) => void
  onClose: () => void
}

interface DraftSegment {
  side: Side
  minutes: number
}

const QUICK_SIDE_OPTIONS: { value: Side; label: string }[] = [
  { value: 'L', label: 'Left' },
  { value: 'R', label: 'Right' },
]

export function EditFeedingSheet({
  session,
  onSave,
  onSaveQuick,
  onDelete,
  onClose,
}: EditFeedingSheetProps) {
  const [startTimeStr, setStartTimeStr] = useState<string>(() =>
    toTimeInputValue(session.startedAt),
  )
  const [quickSide, setQuickSide] = useState<Side>(
    () => session.segments[0]?.side ?? 'L',
  )
  const [drafts, setDrafts] = useState<DraftSegment[]>(() =>
    session.segments.map((seg) => ({
      side: seg.side,
      minutes: Math.max(
        1,
        Math.round(((seg.endedAt ?? session.endedAt) - seg.startedAt) / 60_000),
      ),
    })),
  )
  const [confirmDelete, setConfirmDelete] = useState(false)

  const adjustMinutes = (index: number, delta: number) => {
    setDrafts((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? { ...item, minutes: Math.max(1, item.minutes + delta) }
          : item,
      ),
    )
  }

  const toggleSegmentSide = (index: number) => {
    setDrafts((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, side: oppositeSide(item.side) } : item,
      ),
    )
  }

  const handleAddSecondSide = () => {
    const firstSide = drafts[0]?.side ?? 'L'
    setDrafts((prev) => [...prev, { side: oppositeSide(firstSide), minutes: 8 }])
  }

  const handleRemoveSegment = (index: number) => {
    if (drafts.length <= 1) return
    setDrafts((prev) => prev.filter((_, idx) => idx !== index))
  }

  const handleSave = () => {
    const parsedStart = applyTimeInputToReference(
      startTimeStr,
      session.startedAt,
    )
    const nextStart = parsedStart ?? session.startedAt
    if (session.quickLog) {
      onSaveQuick(session.id, nextStart, quickSide)
    } else {
      onSave(session.id, nextStart, drafts)
    }
    onClose()
  }

  const handleDeleteClick = () => {
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    onDelete(session.id)
    onClose()
  }

  if (session.quickLog) {
    return (
      <BottomSheet
        title={`Edit Feeding · ${formatTimeOfDay(session.startedAt)}`}
        onClose={onClose}
      >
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

        <div className="field-label">Start time</div>
        <div className="time-input-row">
          <span>Started at</span>
          <input
            type="time"
            className="time-input"
            aria-label="Feeding start time"
            value={startTimeStr}
            onChange={(e) => setStartTimeStr(e.target.value)}
          />
        </div>

        <button type="button" className="sheet-primary-btn" onClick={handleSave}>
          Save Changes
        </button>

        <button
          type="button"
          className={`sheet-danger-btn ${confirmDelete ? 'sheet-danger-confirm' : ''}`}
          onClick={handleDeleteClick}
        >
          {confirmDelete ? 'Tap again to delete entry' : 'Delete Entry'}
        </button>
      </BottomSheet>
    )
  }

  return (
    <BottomSheet
      title={`Edit Feeding · ${formatTimeOfDay(session.startedAt)}`}
      onClose={onClose}
    >
      <div className="field-label">Start time</div>
      <div className="time-input-row">
        <span>Started at</span>
        <input
          type="time"
          className="time-input"
          aria-label="Feeding start time"
          value={startTimeStr}
          onChange={(e) => setStartTimeStr(e.target.value)}
        />
      </div>

      <div className="field-label">Duration by side</div>
      <div className="stepper-list">
        {drafts.map((seg, idx) => (
          <div key={`${idx}-${seg.side}`} className="stepper-row">
            <div className="stepper-info">
              <button
                type="button"
                className={`side-pill ${seg.side}`}
                onClick={() => toggleSegmentSide(idx)}
                style={{ border: 'none', cursor: 'pointer' }}
                title="Tap to swap L / R"
                aria-label={`Swap side from ${seg.side === 'L' ? 'Left' : 'Right'}`}
              >
                {seg.side}
              </button>
              <span>{seg.minutes}m</span>
            </div>

            <div className="stepper-btns">
              <button
                type="button"
                className="step-btn"
                onClick={() => adjustMinutes(idx, -5)}
                aria-label={`Subtract 5 minutes from ${seg.side === 'L' ? 'Left' : 'Right'}`}
              >
                -5
              </button>
              <button
                type="button"
                className="step-btn"
                onClick={() => adjustMinutes(idx, -1)}
                aria-label={`Subtract 1 minute from ${seg.side === 'L' ? 'Left' : 'Right'}`}
              >
                -1
              </button>
              <button
                type="button"
                className="step-btn"
                onClick={() => adjustMinutes(idx, 1)}
                aria-label={`Add 1 minute to ${seg.side === 'L' ? 'Left' : 'Right'}`}
              >
                +1
              </button>
              <button
                type="button"
                className="step-btn"
                onClick={() => adjustMinutes(idx, 5)}
                aria-label={`Add 5 minutes to ${seg.side === 'L' ? 'Left' : 'Right'}`}
              >
                +5
              </button>
              {drafts.length > 1 && (
                <button
                  type="button"
                  className="step-btn"
                  onClick={() => handleRemoveSegment(idx)}
                  aria-label="Remove segment"
                >
                  ×
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {drafts.length === 1 && (
        <button
          type="button"
          className="sheet-secondary-btn"
          onClick={handleAddSecondSide}
        >
          + Add second side
        </button>
      )}

      <button type="button" className="sheet-primary-btn" onClick={handleSave}>
        Save Changes
      </button>

      <button
        type="button"
        className={`sheet-danger-btn ${confirmDelete ? 'sheet-danger-confirm' : ''}`}
        onClick={handleDeleteClick}
      >
        {confirmDelete ? 'Tap again to delete entry' : 'Delete Entry'}
      </button>
    </BottomSheet>
  )
}
