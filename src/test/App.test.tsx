import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../App'
import {
  resetDbConnectionForTests,
  saveActiveSession,
  saveSession,
} from '../storage/db'
import {
  createManualSession,
  createQuickSession,
  startNewSession,
} from '../domain/feedingLogic'

async function resetPersistence() {
  await resetDbConnectionForTests()
  localStorage.clear()
  document.documentElement.dataset.theme = 'light'
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase('nuzzle-db')
    req.onsuccess = () => resolve()
    req.onerror = () => resolve()
    req.onblocked = () => resolve()
  })
}

describe('Nuzzle App integration', () => {
  beforeEach(async () => {
    await resetPersistence()
  })

  it('supports 1-tap start, 1-tap switch, 1-tap end, and Undo', async () => {
    const user = userEvent.setup()
    render(<App />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Start Left' })).toBeInTheDocument()
    })

    // 1-tap start Left
    await user.click(screen.getByRole('button', { name: 'Start Left' }))
    expect(screen.getByText(/Nursing · Left Side/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Switch to Right' })).toBeInTheDocument()

    // 1-tap switch to Right
    await user.click(screen.getByRole('button', { name: 'Switch to Right' }))
    expect(screen.getByText(/Nursing · Right Side/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Switch to Left' })).toBeInTheDocument()

    // 1-tap end feeding
    await user.click(screen.getByRole('button', { name: 'End Feeding' }))
    await waitFor(() => {
      expect(screen.getByText(/Suggested Next/i)).toBeInTheDocument()
    })
    expect(screen.getByText(/Start on Right/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument()

    // Undo restores the active session cleanly
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(screen.getByText(/Nursing · Right Side/i)).toBeInTheDocument()
    expect(screen.getByText(/Your feedings will show up here/i)).toBeInTheDocument()
  })

  it('survives app reload while a feeding is running and recovers forgot-to-end', async () => {
    const user = userEvent.setup()
    // Seed a feeding that started 52 minutes ago (forgot to hit end!)
    const started52mAgo = Date.now() - 52 * 60_000
    await saveActiveSession(startNewSession('L', started52mAgo))

    const { unmount } = render(<App />)

    await waitFor(() => {
      expect(screen.getByText(/Nursing · Left Side/i)).toBeInTheDocument()
      expect(screen.getByText(/Still nursing\?/i)).toBeInTheDocument()
    })

    // Unmount and remount to simulate closing & reopening PWA
    unmount()
    render(<App />)

    await waitFor(() => {
      expect(screen.getByText(/Still nursing\?/i)).toBeInTheDocument()
    })

    // Open Forgot-to-End sheet and choose 15m -> Save & End
    await user.click(screen.getByRole('button', { name: /Still nursing\?/i }))
    expect(screen.getByRole('dialog', { name: 'Forgot to hit end?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '15m' }))
    await user.click(screen.getByRole('button', { name: 'Save & End' }))

    await waitFor(() => {
      expect(screen.getByText(/Start on Right/i)).toBeInTheDocument()
      expect(screen.getByText('15m')).toBeInTheDocument()
    })
  })

  it('logs missed feedings, edits existing entries, deletes entries, and toggles 3 AM Night Mode', async () => {
    const user = userEvent.setup()
    render(<App />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '+ Log past' })).toBeInTheDocument()
    })

    // Log a missed feeding
    await user.click(screen.getByRole('button', { name: '+ Log past' }))
    expect(screen.getByRole('dialog', { name: 'Log Missed Feeding' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Right' }))
    await user.click(screen.getByRole('button', { name: '10m' }))
    await user.click(screen.getByRole('button', { name: 'Add to Log' }))

    await waitFor(() => {
      expect(screen.getByText('10m')).toBeInTheDocument()
      expect(screen.getByText(/Start on Left/i)).toBeInTheDocument()
    })

    // Tap the saved entry to open Edit sheet and add +5m
    await user.click(screen.getByRole('button', { name: /Right side/i }))
    expect(screen.getByRole('dialog', { name: /Edit Feeding/i })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add 5 minutes to Right' }))
    await user.click(screen.getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => {
      expect(screen.getByText('15m')).toBeInTheDocument()
    })

    // Reopen and two-tap delete
    await user.click(screen.getByRole('button', { name: /Right side/i }))
    await user.click(screen.getByRole('button', { name: 'Delete Entry' }))
    await user.click(screen.getByRole('button', { name: 'Tap again to delete entry' }))

    await waitFor(() => {
      expect(screen.getByText(/Your feedings will show up here/i)).toBeInTheDocument()
    })

    // Toggle 3 AM Night Mode
    await user.click(screen.getByRole('button', { name: /Switch to 3 AM night mode/i }))
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('supports 1-Tap mode: 1-tap log without timer, Undo deletes entry, and hides next-side rule', async () => {
    const user = userEvent.setup()
    render(<App />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Open settings and backup' })).toBeInTheDocument()
    })

    // Switch to 1-Tap mode in Settings
    await user.click(screen.getByRole('button', { name: 'Open settings and backup' }))
    const settingsDialog = screen.getByRole('dialog', { name: 'Settings & Backup' })
    expect(within(settingsDialog).getByText('Next-side reminder')).toBeInTheDocument()

    await user.click(within(settingsDialog).getByRole('button', { name: '1-Tap' }))
    expect(within(settingsDialog).queryByText('Next-side reminder')).not.toBeInTheDocument()
    await user.click(within(settingsDialog).getByRole('button', { name: 'Close' }))

    expect(screen.getByText('Log a feeding')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Started Left' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Started Right' })).toBeInTheDocument()

    // 1-tap log Left
    await user.click(screen.getByRole('button', { name: 'Started Left' }))

    await waitFor(() => {
      expect(screen.getByText(/Start on Right/i)).toBeInTheDocument()
    })
    expect(screen.queryByText(/Nursing/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'End Feeding' })).not.toBeInTheDocument()
    expect(screen.getByText(/Last: Started Left/i)).toBeInTheDocument()

    const logSection = screen.getByRole('region', { name: 'Recent feedings' })
    expect(within(logSection).getByText(/Just now · Started Left/i)).toBeInTheDocument()
    expect(within(logSection).queryByText('< 1m')).not.toBeInTheDocument()

    // Undo deletes the 1-tap entry cleanly
    const undoBtn = screen.getByRole('button', { name: 'Undo' })
    await user.click(undoBtn)
    await waitFor(() => {
      expect(screen.getByText('Log a feeding')).toBeInTheDocument()
    })
    expect(screen.getByText(/Your feedings will show up here/i)).toBeInTheDocument()
  })

  it('uses simplified Log Past and Edit sheets in 1-Tap mode', async () => {
    const user = userEvent.setup()
    render(<App />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Open settings and backup' })).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: 'Open settings and backup' }))
    await user.click(screen.getByRole('button', { name: '1-Tap' }))
    await user.click(screen.getByRole('button', { name: 'Close' }))

    // Simplified Log Past sheet
    await user.click(screen.getByRole('button', { name: '+ Log past' }))
    const logPastDialog = screen.getByRole('dialog', { name: 'Log Missed Feeding' })
    expect(within(logPastDialog).getByText('Side started')).toBeInTheDocument()
    expect(within(logPastDialog).getByText('When it started')).toBeInTheDocument()
    expect(within(logPastDialog).queryByText('Total duration')).not.toBeInTheDocument()
    expect(within(logPastDialog).queryByRole('button', { name: 'L → R' })).not.toBeInTheDocument()

    await user.click(within(logPastDialog).getByRole('button', { name: 'Right' }))
    await user.click(within(logPastDialog).getByRole('button', { name: '30m ago' }))
    await user.click(within(logPastDialog).getByRole('button', { name: 'Add to Log' }))

    await waitFor(() => {
      expect(screen.getByText(/Start on Left/i)).toBeInTheDocument()
    })
    expect(screen.getByText(/Last: Started Right · 30m ago/i)).toBeInTheDocument()

    // Simplified Edit sheet
    const logSection = screen.getByRole('region', { name: 'Recent feedings' })
    await user.click(within(logSection).getByRole('button', { name: /Started Right/i }))

    const editDialog = screen.getByRole('dialog', { name: /Edit Feeding/i })
    expect(within(editDialog).getByText('Side started')).toBeInTheDocument()
    expect(within(editDialog).queryByText('Duration by side')).not.toBeInTheDocument()
    expect(within(editDialog).queryByRole('button', { name: /\+5/ })).not.toBeInTheDocument()

    await user.click(within(editDialog).getByRole('button', { name: 'Left' }))
    await user.click(within(editDialog).getByRole('button', { name: 'Save Changes' }))

    await waitFor(() => {
      expect(screen.getByText(/Start on Right/i)).toBeInTheDocument()
    })

    // Reopen and delete
    await user.click(within(logSection).getByRole('button', { name: /Started Left/i }))
    await user.click(screen.getByRole('button', { name: 'Delete Entry' }))
    await user.click(screen.getByRole('button', { name: 'Tap again to delete entry' }))
    await waitFor(() => {
      expect(screen.getByText(/Your feedings will show up here/i)).toBeInTheDocument()
    })
  })

  it('converts a running timer to a 1-tap entry when switching to 1-Tap and preserves timed history', async () => {
    const user = userEvent.setup()
    const olderTimed = createManualSession({
      sides: 'R',
      totalMinutes: 12,
      endedAt: Date.now() - 3 * 60 * 60_000,
    })
    await saveSession(olderTimed)

    const { unmount } = render(<App />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Start Left' })).toBeInTheDocument()
    })

    // Start a timer on Left
    await user.click(screen.getByRole('button', { name: 'Start Left' }))
    expect(screen.getByText(/Nursing · Left Side/i)).toBeInTheDocument()

    // Switch to 1-Tap while timer is running
    await user.click(screen.getByRole('button', { name: 'Open settings and backup' }))
    await user.click(screen.getByRole('button', { name: '1-Tap' }))
    await user.click(screen.getByRole('button', { name: 'Close' }))

    await waitFor(() => {
      expect(screen.getByText(/Start on Right/i)).toBeInTheDocument()
    })
    expect(screen.queryByText(/Nursing/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'End Feeding' })).not.toBeInTheDocument()

    const logSection = screen.getByRole('region', { name: 'Recent feedings' })
    expect(within(logSection).getByText(/Started Left/i)).toBeInTheDocument()
    expect(within(logSection).getByText('12m')).toBeInTheDocument()

    // Tapping the older timed session still opens full duration editor
    await user.click(within(logSection).getByRole('button', { name: /Right side/i }))
    const timedEditDialog = screen.getByRole('dialog', { name: /Edit Feeding/i })
    expect(within(timedEditDialog).getByText('Duration by side')).toBeInTheDocument()
    await user.click(within(timedEditDialog).getByRole('button', { name: 'Close' }))

    // Remounting keeps 1-Tap mode and does not resurrect active timer
    unmount()
    render(<App />)
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Started Left' })).toBeInTheDocument()
    })
    expect(screen.queryByText(/Nursing/i)).not.toBeInTheDocument()
  })

  it('shows time between consecutive feedings across same-day and overnight rows', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const fakeNow = new Date(2026, 11, 13, 9, 0, 0).getTime()
      vi.setSystemTime(fakeNow)

      const latest = createQuickSession(
        'L',
        new Date(2026, 11, 13, 8, 0, 0).getTime(),
      )
      const earlierToday = createQuickSession(
        'R',
        new Date(2026, 11, 13, 5, 30, 0).getTime(),
      )
      const yesterdayNight = createQuickSession(
        'L',
        new Date(2026, 11, 12, 22, 0, 0).getTime(),
      )

      await saveSession(yesterdayNight)
      await saveSession(earlierToday)
      await saveSession(latest)

      render(<App />)

      const logSection = screen.getByRole('region', { name: 'Recent feedings' })
      await waitFor(() => {
        expect(within(logSection).getByText('Today')).toBeInTheDocument()
      })

      expect(within(logSection).getByText('Yesterday')).toBeInTheDocument()
      expect(within(logSection).getByText(/1h ago · Started Left/i)).toBeInTheDocument()
      expect(within(logSection).getByText('Started Right')).toBeInTheDocument()
      expect(within(logSection).getByText('Started Left')).toBeInTheDocument()
      expect(within(logSection).queryByText(/3h 30m ago/i)).not.toBeInTheDocument()
      expect(within(logSection).queryByText(/11h ago/i)).not.toBeInTheDocument()

      const gaps = within(logSection).getAllByLabelText(/between feedings$/i)
      expect(gaps).toHaveLength(2)
      expect(gaps[0]).toHaveTextContent('2h 30m')
      expect(gaps[1]).toHaveTextContent('7h 30m')
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows 14 gaps for 15 visible rows and reveals the 15th gap when expanded', async () => {
    const user = userEvent.setup()
    const base = Date.now()
    for (let i = 0; i < 16; i += 1) {
      await saveSession(
        createQuickSession(i % 2 === 0 ? 'L' : 'R', base - (i + 1) * 60 * 60_000),
      )
    }

    render(<App />)

    const logSection = screen.getByRole('region', { name: 'Recent feedings' })
    await waitFor(() => {
      expect(within(logSection).getByRole('button', { name: 'Show all 16 feedings' })).toBeInTheDocument()
    })

    expect(within(logSection).getAllByLabelText(/between feedings$/i)).toHaveLength(14)

    await user.click(within(logSection).getByRole('button', { name: 'Show all 16 feedings' }))
    expect(within(logSection).getAllByLabelText(/between feedings$/i)).toHaveLength(15)
  })
})
