// UI preferences (not user data): kept in localStorage so the theme applies before
// React starts, with no flash. index.html reads the same key in a tiny inline script.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { setBarsFor } from '../lib/native'
import { DEFAULT_LOGO, LOGOS, type LogoId } from '../brand/logos'
import { NOTIFY_DEFAULTS, type NotifySettings } from '../notify/settings'

export type Theme = 'cosmos' | 'glass' | 'pixel' | 'neon'
export type Mode = 'dark' | 'light'
export type Motion = 'expressive' | 'balanced' | 'subtle' | 'reduced'
export type Lang = 'ar' | 'en'

/** In the order they are offered; the first one is what a new person starts with. */
export const THEMES: Theme[] = ['glass', 'cosmos', 'pixel', 'neon']
export const THEME_NAMES: Record<Theme, string> = { cosmos: 'Cosmos', glass: 'Liquid Glass', pixel: 'Pixel', neon: 'Neon Drive' }
export const MOTIONS: Motion[] = ['expressive', 'balanced', 'subtle', 'reduced']
export const PREFS_KEY = 'lifeos-prefs'
/** First word of a Google display name, used for the greeting. */
export const firstName = (n: string) => n.trim().split(/\s+/)[0] ?? ''
export type DockKey = 'calendar' | 'tasks' | 'notes' | 'projects' | 'focus' | 'learning' | 'fitness' | 'hobbies' | 'library' | 'insights' | 'none'
export type CalView = 'day' | 'week' | 'month' | 'year'
export type SpaceKey = 'projects' | 'learning' | 'fitness' | 'hobbies' | 'library' | 'insights' | 'notes' | 'tasks'
export const SPACES: SpaceKey[] = ['tasks', 'notes', 'projects', 'learning', 'fitness', 'hobbies', 'library', 'insights']

interface Prefs {
  theme: Theme
  mode: Mode
  /** In dark mode: a pure black sky and pure black behind everything (AMOLED screens). */
  amoled: boolean
  motion: Motion
  /** How much decoration to draw: auto = smooth on touch screens (see ui/fx.ts). */
  effects: Effects
  lang: Lang
  onboarded: boolean
  /** What the app calls you (greeting, tour). Stays on this device. */
  name: string
  /** The animated walkthrough has been shown once. */
  tourSeen: boolean
  lastExport: number | null
  spaces: Record<SpaceKey, boolean>
  /** The two bottom-bar buttons you choose (Today, Worlds and Settings are always there). */
  dock: [DockKey, DockKey]
  /** The calendar's last view. */
  calView: CalView
  planets: boolean
  /** Realistic 3D planets where the app has them: auto (capable devices, not the Pixel theme), on or off. */
  planets3d: 'auto' | 'on' | 'off'
  /** Planet Lab planet chosen for a space or world look, by its kind (see planet3d/assign.ts). */
  planetOf: Record<string, string>
  /** Inside a world, the whole app takes that planet's colours, backdrop and particles. */
  worldLook: boolean
  /** Which NOUS logo the app shows (in the app and on the browser tab). */
  logo: LogoId
  focusMin: number
  syncOn: boolean
  /** Shown in Settings so you can see which Google account holds the copy. Stays on this device. */
  account: { email: string; name: string; picture: string } | null
  autoSync: boolean
  lastSync: number | null
  /** Reminders on this device. */
  notify: NotifySettings
  /** The card on Today that offers reminders was answered. */
  notifyAsked: boolean
  set: (p: Partial<Omit<Prefs, 'set'>>) => void
}

const systemMotion = (): Motion =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'expressive'

/** `smooth` saves the phone's work, `full` draws every effect. */
export type Effects = 'auto' | 'smooth' | 'full'

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      theme: THEMES[0],
      mode: 'dark',
      amoled: false,
      motion: systemMotion(),
      effects: 'auto',
      lang: 'ar',
      onboarded: false,
      name: '',
      tourSeen: false,
      lastExport: null,
      spaces: { projects: true, learning: true, fitness: true, hobbies: true, library: true, insights: true, notes: true, tasks: true },
      dock: ['calendar', 'tasks'],
      calView: 'month',
      planets: true,
      planets3d: 'auto',
      planetOf: {},
      worldLook: true,
      logo: DEFAULT_LOGO,
      focusMin: 25,
      syncOn: false,
      account: null,
      autoSync: true,
      lastSync: null,
      notify: NOTIFY_DEFAULTS,
      notifyAsked: false,
      set: (p) => set(p),
    }),
    {
      name: PREFS_KEY,
      version: 2,
      // v1 → v2 only added fields; keep everything the user already chose.
      migrate: (old) => old as Prefs,
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Prefs>
        // New spaces added in later versions start visible.
        const merged = { ...current, ...p, spaces: { ...current.spaces, ...(p.spaces ?? {}) }, notify: { ...current.notify, ...(p.notify ?? {}) } }
        // A theme that was removed (Eclipse and Sanctum, in 0.11) falls back to the default.
        if (!THEMES.includes(merged.theme)) merged.theme = THEMES[0]
        if (!LOGOS.includes(merged.logo)) merged.logo = DEFAULT_LOGO
        return merged
      },
    },
  ),
)

/** Pure black is on: a kind of dark mode, in every theme. */
export const isBlack = (p: Pick<Prefs, 'mode' | 'amoled'>) => p.amoled && p.mode === 'dark'

/** Mirrors preferences onto <html> so CSS tokens switch instantly. */
export function applyPrefsToDocument(p: Pick<Prefs, 'theme' | 'mode' | 'amoled' | 'motion' | 'lang'>) {
  const el = document.documentElement
  el.dataset.theme = p.theme
  el.dataset.mode = p.mode
  if (isBlack(p)) el.dataset.black = ''
  else delete el.dataset.black
  el.dataset.motion = p.motion
  el.lang = p.lang
  el.dir = p.lang === 'ar' ? 'rtl' : 'ltr'
  const bg = getComputedStyle(el).getPropertyValue('--bg').trim()
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg || '#05060d')
  setBarsFor(p.mode)
}
