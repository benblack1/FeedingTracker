import type { ActiveSession, Side, TrackingMode } from '../types/feeding'
import { getActiveCurrentSide } from '../domain/feedingLogic'

interface ThumbControlsProps {
  trackingMode: TrackingMode
  activeSession: ActiveSession | null
  suggestedNextSide: Side | null
  onStartSide: (side: Side) => void
  onQuickLogSide: (side: Side) => void
  onSwitchSide: (side: Side) => void
  onEndFeeding: () => void
}

export function ThumbControls({
  trackingMode,
  activeSession,
  suggestedNextSide,
  onStartSide,
  onQuickLogSide,
  onSwitchSide,
  onEndFeeding,
}: ThumbControlsProps) {
  const isQuickMode = trackingMode === 'quick'
  const isActive = !isQuickMode && Boolean(activeSession)
  const currentSide =
    isActive && activeSession ? getActiveCurrentSide(activeSession) : null

  const renderSideButton = (side: Side) => {
    const fullName = side === 'L' ? 'Left' : 'Right'
    const isCurrent = isActive && currentSide === side
    const isRecommended = !isActive && suggestedNextSide === side

    const classNames = ['side-btn', side]
    if (isCurrent) classNames.push('active-side')
    if (isRecommended) classNames.push('recommended')

    const labelText = isQuickMode
      ? `Started ${fullName}`
      : !isActive
        ? `Start ${fullName}`
        : isCurrent
          ? `Nursing ${fullName}`
          : `Switch to ${fullName}`

    const handleClick = () => {
      if (isQuickMode) {
        onQuickLogSide(side)
      } else if (!isActive) {
        onStartSide(side)
      } else if (!isCurrent) {
        onSwitchSide(side)
      }
    }

    return (
      <button
        key={side}
        type="button"
        className={classNames.join(' ')}
        onClick={handleClick}
        aria-pressed={isCurrent}
        aria-label={labelText}
      >
        {isRecommended && (
          <span className={`next-badge ${side}`}>Next</span>
        )}
        {isCurrent && <span className="active-dot-corner" aria-hidden="true" />}
        <span className="side-letter">{side}</span>
        <span className="side-label">{labelText}</span>
      </button>
    )
  }

  return (
    <section className="thumb-zone" aria-label="Feeding controls">
      <div className="side-grid">
        {renderSideButton('L')}
        {renderSideButton('R')}
      </div>

      {isActive && (
        <button
          type="button"
          className="end-btn"
          onClick={onEndFeeding}
        >
          End Feeding
        </button>
      )}
    </section>
  )
}
