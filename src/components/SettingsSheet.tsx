import { useRef, useState } from 'react'
import type {
  AppSettings,
  NextSideRule,
  ThemePreference,
  TrackingMode,
} from '../types/feeding'
import type { PersistenceStatus } from '../storage/db'
import { BottomSheet } from './BottomSheet'

interface SettingsSheetProps {
  settings: AppSettings
  persistenceStatus: PersistenceStatus
  sessionCount: number
  onUpdateSettings: (partial: Partial<AppSettings>) => void
  onExportBackup: () => string
  onImportBackup: (rawJson: string) => Promise<number>
  onClose: () => void
}

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'auto', label: 'Auto (iPhone)' },
  { value: 'light', label: 'Warm Day' },
  { value: 'dark', label: '3 AM Night' },
]

const RULE_OPTIONS: { value: NextSideRule; label: string }[] = [
  { value: 'alternate-start', label: 'Alternate starting side' },
  { value: 'opposite-last', label: 'Opposite side finished' },
]

const MODE_OPTIONS: { value: TrackingMode; label: string }[] = [
  { value: 'timer', label: 'Timer' },
  { value: 'quick', label: '1-Tap' },
]

export function SettingsSheet({
  settings,
  persistenceStatus,
  sessionCount,
  onUpdateSettings,
  onExportBackup,
  onImportBackup,
  onClose,
}: SettingsSheetProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [backupMessage, setBackupMessage] = useState<string>('')

  const handleDownloadBackup = () => {
    const json = onExportBackup()
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    const dateStamp = new Date().toISOString().slice(0, 10)
    link.href = url
    link.download = `nuzzle-backup-${dateStamp}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    setBackupMessage(`Exported ${sessionCount} feeding${sessionCount === 1 ? '' : 's'}.`)
  }

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const text = await file.text()
      const count = await onImportBackup(text)
      setBackupMessage(`Restored ${count} feeding${count === 1 ? '' : 's'}.`)
    } catch (err) {
      setBackupMessage(
        err instanceof Error ? err.message : 'Could not read backup file.',
      )
    }
  }

  const storageLabel =
    persistenceStatus === 'granted'
      ? 'Protected on this phone (persistent storage active).'
      : 'Saved locally in IndexedDB. Install to Home Screen on iPhone for strongest persistence.'

  return (
    <BottomSheet title="Settings & Backup" onClose={onClose}>
      <div className="field-label">Tracking mode</div>
      <div className="chip-row">
        {MODE_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            className={`chip-btn ${settings.trackingMode === opt.value ? 'selected' : ''}`}
            onClick={() => onUpdateSettings({ trackingMode: opt.value })}
          >
            {opt.label}
          </button>
        ))}
      </div>
      <p className="settings-status">
        {settings.trackingMode === 'quick'
          ? '1 tap logs which side you started on and the time — no timer to stop.'
          : 'Track start time, switch sides, and duration for each feeding.'}
      </p>

      <div className="field-label">Appearance</div>
      <div className="chip-row">
        {THEME_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            className={`chip-btn ${settings.theme === opt.value ? 'selected' : ''}`}
            onClick={() => onUpdateSettings({ theme: opt.value })}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {settings.trackingMode === 'timer' && (
        <>
          <div className="field-label">Next-side reminder</div>
          <div className="chip-row">
            {RULE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`chip-btn ${settings.nextSideRule === opt.value ? 'selected' : ''}`}
                onClick={() => onUpdateSettings({ nextSideRule: opt.value })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="field-label">On-device data ({sessionCount} saved)</div>
      <p className="settings-status">{storageLabel}</p>

      <button
        type="button"
        className="sheet-secondary-btn"
        onClick={handleDownloadBackup}
      >
        Export Backup (JSON)
      </button>

      <button
        type="button"
        className="sheet-secondary-btn"
        onClick={() => fileInputRef.current?.click()}
      >
        Restore from Backup
      </button>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="file-input-hidden"
        aria-label="Import backup JSON file"
        onChange={(e) => {
          void handleImportFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      {backupMessage && (
        <p className="settings-status" role="status">
          {backupMessage}
        </p>
      )}
    </BottomSheet>
  )
}
