// The bottom bar: Today, Worlds and Settings are always there; the other two buttons are yours to
// choose in Settings (pref `dock`).
import type { ReactNode } from 'react'
import type { Key } from '../lib/i18n'
import type { DockKey } from '../state/prefs'
import { IcBook, IcCalendar, IcCheck, IcFlag, IcFocus, IcHobby, IcInsights, IcLib, IcNote, IcProjects } from './icons'
import type { Route } from './router'

export const DOCK: Record<Exclude<DockKey, 'none'>, { label: Key; icon: ReactNode; route: Route; match: Route['name'][] }> = {
  calendar: { label: 'calendar', icon: <IcCalendar />, route: { name: 'calendar' }, match: ['calendar'] },
  tasks: { label: 'tasks', icon: <IcCheck />, route: { name: 'tasks' }, match: ['tasks'] },
  notes: { label: 'notesTitle', icon: <IcNote />, route: { name: 'notes' }, match: ['notes', 'note'] },
  projects: { label: 'projects', icon: <IcProjects />, route: { name: 'projects' }, match: ['projects', 'project'] },
  focus: { label: 'focus', icon: <IcFocus />, route: { name: 'focus' }, match: ['focus'] },
  learning: { label: 'learning', icon: <IcBook />, route: { name: 'learning' }, match: ['learning', 'path'] },
  fitness: { label: 'fitness', icon: <IcFlag />, route: { name: 'fitness' }, match: ['fitness', 'routine'] },
  hobbies: { label: 'hobbies', icon: <IcHobby />, route: { name: 'hobbies' }, match: ['hobbies', 'hobby'] },
  library: { label: 'library', icon: <IcLib />, route: { name: 'library' }, match: ['library', 'media'] },
  insights: { label: 'insights', icon: <IcInsights />, route: { name: 'insights' }, match: ['insights'] },
}
export const DOCK_KEYS = Object.keys(DOCK) as Exclude<DockKey, 'none'>[]
