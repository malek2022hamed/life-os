// What the person chooses about reminders. Kept with the other preferences, on each device: the
// phone can remind you while the laptop stays quiet.
export interface NotifySettings {
  on: boolean
  /** Tasks with a time, and calendar appointments: this many minutes before, unless one says otherwise. */
  before: number
  /** The morning summary, and the day-before word about deadlines. Times are minutes from midnight. */
  morning: boolean
  morningAt: number
  evening: boolean
  eveningAt: number
  habits: boolean
  focus: boolean
}

export const NOTIFY_DEFAULTS: NotifySettings = { on: false, before: 10, morning: true, morningAt: 9 * 60, evening: false, eveningAt: 21 * 60, habits: true, focus: true }
