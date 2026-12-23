// Switching task views without reloading: Upcoming groups tasks by their date, and drew for a moment
// the undated tasks of the view before it, which crashed the app to a black screen (0.10.0).
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Repo, TaskRow } from '../db/repo'
import { addDays } from '../lib/days'
import { localDay } from '../lib/i18n'
import { RepoProvider } from '../state/data'
import { usePrefs } from '../state/prefs'
import { handleBack, onBack } from '../ui/backButton'
import { ErrorBoundary } from '../ui/ErrorBoundary'
import { Tasks } from './Tasks'

vi.mock('../ui/ModuleHeader', () => ({ ModuleHeader: () => null }))

const task = (id: string, title: string, due: string | null) => ({ id, title, notes: '', due_date: due, done_at: null, priority: 0, home: 0 }) as unknown as TaskRow
const repo = {
  db: { onChange: () => () => {} },
  listTaskLists: async () => [],
  taskCounts: async () => ({ inbox: 1, today: 0, upcoming: 1, all: 2 }),
  tasksView: async (v: unknown) => (v === 'upcoming' ? [task('b', 'Dentist', addDays(localDay(), 1))] : [task('a', 'No date', null)]),
} as unknown as Repo

beforeEach(() => usePrefs.setState({ lang: 'en' }))
afterEach(cleanup)

describe('Tasks', () => {
  it('goes from Inbox to Upcoming without crashing', async () => {
    const page = (view: string) => (
      <RepoProvider value={repo}>
        <Tasks view={view} />
      </RepoProvider>
    )
    const { rerender } = render(page('inbox'))
    await screen.findByText('No date')
    rerender(page('upcoming'))
    expect(screen.queryByText('No date')).toBeNull()
    await screen.findByText('Dentist')
  })
})

describe('ErrorBoundary', () => {
  it('shows a message instead of an empty page, and recovers on another page', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    const Bad = () => {
      throw new Error('boom')
    }
    const { rerender } = render(<ErrorBoundary resetKey="a"><Bad /></ErrorBoundary>)
    expect(screen.getByRole('alert')).toBeTruthy()
    rerender(<ErrorBoundary resetKey="b"><p>fine</p></ErrorBoundary>)
    await waitFor(() => screen.getByText('fine'))
    quiet.mockRestore()
  })
})

describe('Android back', () => {
  it('closes the top sheet first, then leaves the app from Today', () => {
    location.hash = '#/today'
    const close = vi.fn(), leave = vi.fn()
    const off = onBack(close)
    handleBack(true, leave)
    expect(close).toHaveBeenCalledOnce()
    expect(leave).not.toHaveBeenCalled()
    off()
    handleBack(true, leave)
    expect(leave).toHaveBeenCalledOnce()
  })
})
