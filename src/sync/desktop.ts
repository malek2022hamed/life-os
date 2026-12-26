// Google sign-in for the Windows app. Google refuses its web sign-in from the app's private address
// (app://life-os), and does not allow it inside an app's own window. So the program opens a page of
// our site in the person's browser, they sign in there, and the page hands the token back to the
// program on the same computer (desktop/google.cjs), sealed with a key made for that one sign-in.
import { create } from 'zustand'
import type { Grant } from './google'

type Bridge = {
  googleSignIn: (o: { hint?: string; lang: string }) => Promise<{ token?: string; expiresIn?: number; error?: string }>
  cancelGoogleSignIn: () => void
}
declare global {
  interface Window {
    nousDesktop?: Bridge
  }
}

export const DESKTOP = typeof window !== 'undefined' && !!window.nousDesktop

/** True while the person is signing in in their browser: the app shows a small "waiting" sheet. */
export const useDesktopSignIn = create<{ waiting: boolean }>()(() => ({ waiting: false }))
export const cancelDesktopSignIn = () => window.nousDesktop?.cancelGoogleSignIn()

export async function desktopSignIn(hint?: string): Promise<Grant> {
  useDesktopSignIn.setState({ waiting: true })
  try {
    const r = await window.nousDesktop!.googleSignIn({ hint, lang: document.documentElement.lang })
    if (r.error || !r.token) throw new Error(r.error ?? 'no token')
    return { token: r.token, expiresIn: r.expiresIn ?? 3600 }
  } finally {
    useDesktopSignIn.setState({ waiting: false })
  }
}
