import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '../App'
import {
  resetDbConnectionForTests,
  saveActiveSession,
} from '../storage/db'
import { startNewSession } from '../domain/feedingLogic'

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
})
