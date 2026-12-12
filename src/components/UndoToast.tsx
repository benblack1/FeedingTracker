interface UndoToastProps {
  message: string
  onUndo: () => void
}

export function UndoToast({ message, onUndo }: UndoToastProps) {
  return (
    <div className="undo-toast-wrap" role="status" aria-live="polite">
      <div className="undo-toast">
        <span>{message}</span>
        <button type="button" className="undo-btn" onClick={onUndo}>
          Undo
        </button>
      </div>
    </div>
  )
}
