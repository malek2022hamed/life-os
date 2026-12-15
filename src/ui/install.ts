// "Install as an app": Chrome/Edge (Android, Windows, Mac, ChromeOS) fire beforeinstallprompt;
// iPhone/iPad install from Safari's Share menu instead, so we only show instructions there.
import { create } from 'zustand'

type Prompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

const standalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

export const useInstall = create<{ prompt: Prompt | null; installed: boolean }>()(() => ({ prompt: null, installed: standalone() }))

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export function listenForInstall() {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    useInstall.setState({ prompt: e as Prompt })
  })
  addEventListener('appinstalled', () => useInstall.setState({ prompt: null, installed: true }))
}

export async function install() {
  const p = useInstall.getState().prompt
  if (!p) return false
  await p.prompt()
  const { outcome } = await p.userChoice
  useInstall.setState({ prompt: null, installed: outcome === 'accepted' })
  return outcome === 'accepted'
}
