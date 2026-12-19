// On Android the Home Screen icon follows the logo picked in Settings (AppIconPlugin.java switches
// launcher aliases when the app goes to the background). Elsewhere an installed icon can't change.
import { Capacitor, registerPlugin } from '@capacitor/core'

type AppIconPlugin = {
  get(): Promise<{ id: string }>
  set(o: { id: string }): Promise<void>
}

export const canChangeAppIcon = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
const AppIcon = canChangeAppIcon ? registerPlugin<AppIconPlugin>('AppIcon') : null

/** Asks for `id` as the Home Screen icon, if it isn't already. */
export async function syncAppIcon(id: string) {
  if (!AppIcon) return
  try {
    if ((await AppIcon.get()).id !== id) await AppIcon.set({ id })
  } catch (e) {
    console.warn('app icon not changed', e)
  }
}
