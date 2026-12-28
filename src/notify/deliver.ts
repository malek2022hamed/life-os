// Hands the planned reminders (plan.ts) to whatever can show them here:
// - Android and iPhone: the system keeps the list and shows each one on time, app closed or not.
// - Windows: the program keeps the list and shows them while it runs (desktop/reminders.cjs).
// - The website: the page shows them itself, so only while it is open.
import { isNative } from '../lib/native'
import { DESKTOP } from '../sync/desktop'
import type { Notice } from './plan'

/** 'ask': not decided yet; 'none': this browser has no notifications. */
export type Permission = 'granted' | 'denied' | 'ask' | 'none'
export type Act = { action: 'open' | 'done' | 'snooze'; notice: Notice }

export interface Deliverer {
  permission(): Promise<Permission>
  /** Shows the system's question if it can still be asked. Call it from a tap. */
  ask(): Promise<Permission>
  /** Replaces everything that is waiting. */
  set(list: Notice[], words: Words): Promise<void>
  /** Shows one a few seconds from now. */
  test(n: Notice, words: Words): Promise<void>
  onAct(fn: (a: Act) => void): void
  /** Reminders before this moment were shown (or are the system's business): plan only later ones. */
  since(now: number): number
  /** Android: whether reminders may arrive to the minute, and the settings page for it. */
  exact?(): Promise<boolean>
  askExact?(): Promise<boolean>
}
/** The words on buttons and in the system's settings, in the app's language. */
export type Words = { done: string; snooze: string; timed: string; daily: string; focus: string }

let one: Promise<Deliverer> | null = null
export const deliverer = () => (one ??= (isNative ? import('./phone') : DESKTOP ? import('./desktop') : import('./web')).then((m) => m.make()))
