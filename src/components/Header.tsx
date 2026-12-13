interface HeaderProps {
  resolvedTheme: 'light' | 'dark'
  onToggleTheme: () => void
  onOpenSettings: () => void
}

export function Header({
  resolvedTheme,
  onToggleTheme,
  onOpenSettings,
}: HeaderProps) {
  const isDark = resolvedTheme === 'dark'

  return (
    <header className="app-header">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 1024 1024" width="26" height="26">
            <defs>
              <linearGradient id="nuzzleMarkBg" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#B05F45" />
                <stop offset="100%" stopColor="#914730" />
              </linearGradient>
            </defs>
            <rect width="1024" height="1024" fill="url(#nuzzleMarkBg)" />
            <path
              d="M 512 222 C 526 222, 724 436, 724 568 C 724 685, 629 780, 512 780 C 395 780, 300 685, 300 568 C 300 436, 498 222, 512 222 Z"
              fill="#FFFFFF"
            />
          </svg>
        </span>
        <h1 className="brand-name">Nuzzle</h1>
      </div>

      <div className="header-actions">
        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to warm day mode' : 'Switch to 3 AM night mode'}
          title={isDark ? 'Warm Day Mode' : '3 AM Night Mode'}
        >
          {isDark ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
            </svg>
          ) : (
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
          )}
        </button>

        <button
          type="button"
          className="icon-btn"
          onClick={onOpenSettings}
          aria-label="Open settings and backup"
          title="Settings & Backup"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="1" />
            <circle cx="19" cy="12" r="1" />
            <circle cx="5" cy="12" r="1" />
          </svg>
        </button>
      </div>
    </header>
  )
}
