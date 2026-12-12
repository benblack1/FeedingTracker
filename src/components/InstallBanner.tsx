interface InstallBannerProps {
  onDismiss: () => void
}

export function InstallBanner({ onDismiss }: InstallBannerProps) {
  return (
    <div className="install-banner" role="region" aria-label="Install app tip">
      <span>
        Tap <strong>Share</strong> then <strong>Add to Home Screen</strong> to keep Nuzzle 1-tap fast and safe offline.
      </span>
      <button
        type="button"
        className="install-dismiss"
        onClick={onDismiss}
        aria-label="Dismiss install tip"
      >
        ×
      </button>
    </div>
  )
}
