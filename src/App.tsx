import { useState } from 'react'
import type { FeedingSession } from './types/feeding'
import { useFeedingTracker } from './hooks/useFeedingTracker'
import { useWakeLock } from './hooks/useWakeLock'
import { useInstallHint } from './hooks/useInstallHint'
import { Header } from './components/Header'
import { InstallBanner } from './components/InstallBanner'
import { HeroCard } from './components/HeroCard'
import { ThumbControls } from './components/ThumbControls'
import { RecentFeedings } from './components/RecentFeedings'
import { UndoToast } from './components/UndoToast'
import { ForgotEndSheet } from './components/ForgotEndSheet'
import { AdjustStartSheet } from './components/AdjustStartSheet'
import { EditFeedingSheet } from './components/EditFeedingSheet'
import { LogPastSheet } from './components/LogPastSheet'
import { SettingsSheet } from './components/SettingsSheet'

type SheetModal =
  | { type: 'none' }
  | { type: 'forgot-end' }
  | { type: 'adjust-start' }
  | { type: 'log-past' }
  | { type: 'settings' }
  | { type: 'edit'; session: FeedingSession }

export function App() {
  const {
    sessions,
    activeSession,
    settings,
    resolvedTheme,
    now,
    suggestedNextSide,
    undoState,
    persistenceStatus,
    startSide,
    switchSide,
    endFeeding,
    endWithOverrideMinutes,
    endWithCustomTime,
    undoEnd,
    adjustStartTime,
    logQuickSide,
    logPastSession,
    logPastQuickSession,
    editSession,
    editQuickSession,
    removeSession,
    updateSettings,
    toggleQuickTheme,
    exportBackup,
    importBackup,
  } = useFeedingTracker()

  useWakeLock(settings.trackingMode === 'timer' && Boolean(activeSession))
  const { showInstallHint, dismissInstallHint } = useInstallHint()
  const [sheet, setSheet] = useState<SheetModal>({ type: 'none' })

  const closeSheet = () => setSheet({ type: 'none' })
  const lastSession = sessions[0] ?? null

  return (
    <main className="app-shell">
      <Header
        resolvedTheme={resolvedTheme}
        onToggleTheme={toggleQuickTheme}
        onOpenSettings={() => setSheet({ type: 'settings' })}
      />

      {showInstallHint && <InstallBanner onDismiss={dismissInstallHint} />}

      <HeroCard
        trackingMode={settings.trackingMode}
        activeSession={activeSession}
        lastSession={lastSession}
        suggestedNextSide={suggestedNextSide}
        now={now}
        onOpenAdjustStart={() => setSheet({ type: 'adjust-start' })}
        onOpenForgotEnd={() => setSheet({ type: 'forgot-end' })}
      />

      <ThumbControls
        trackingMode={settings.trackingMode}
        activeSession={activeSession}
        suggestedNextSide={suggestedNextSide}
        onStartSide={startSide}
        onQuickLogSide={logQuickSide}
        onSwitchSide={switchSide}
        onEndFeeding={endFeeding}
      />

      <RecentFeedings
        sessions={sessions}
        now={now}
        onSelectSession={(session) => setSheet({ type: 'edit', session })}
        onOpenLogPast={() => setSheet({ type: 'log-past' })}
      />

      {undoState && (
        <UndoToast message={undoState.label} onUndo={undoEnd} />
      )}

      {sheet.type === 'forgot-end' &&
        settings.trackingMode === 'timer' &&
        activeSession && (
          <ForgotEndSheet
            activeSession={activeSession}
            now={now}
            onSaveDuration={endWithOverrideMinutes}
            onSaveCustomEndTime={endWithCustomTime}
            onClose={closeSheet}
          />
        )}

      {sheet.type === 'adjust-start' &&
        settings.trackingMode === 'timer' &&
        activeSession && (
          <AdjustStartSheet
            activeSession={activeSession}
            now={now}
            onSaveStartTime={adjustStartTime}
            onClose={closeSheet}
          />
        )}

      {sheet.type === 'edit' && (
        <EditFeedingSheet
          session={sheet.session}
          onSave={editSession}
          onSaveQuick={editQuickSession}
          onDelete={removeSession}
          onClose={closeSheet}
        />
      )}

      {sheet.type === 'log-past' && (
        <LogPastSheet
          trackingMode={settings.trackingMode}
          suggestedNextSide={suggestedNextSide}
          now={now}
          onSave={logPastSession}
          onSaveQuick={logPastQuickSession}
          onClose={closeSheet}
        />
      )}

      {sheet.type === 'settings' && (
        <SettingsSheet
          settings={settings}
          persistenceStatus={persistenceStatus}
          sessionCount={sessions.length}
          onUpdateSettings={updateSettings}
          onExportBackup={exportBackup}
          onImportBackup={importBackup}
          onClose={closeSheet}
        />
      )}
    </main>
  )
}

export default App
