// Google's web sign-in (Google Identity Services): used by the site itself, and by the page that
// signs in for the Windows app (desktop-sign-in.html). With our function (api/google.ts) Google gives
// a code, and the sign-in lasts; without it, a token that lasts an hour. No secret is in the app.
import { serverReady, tradeCode } from './server'

export const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim()
// drive.appdata: the app's own hidden folder. userinfo email/profile: only to show which account is connected.
export const SCOPE = [
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
].join(' ')

/** What Google hands out: an access token and how many seconds it lasts. `session` is for the Windows app only. */
export type Grant = { token: string; expiresIn: number; scope?: string; session?: string }

type TokenResponse = { access_token?: string; expires_in?: number; scope?: string; error?: string }
type CodeResponse = { code?: string; state?: string; error?: string }
type TokenClient = { requestAccessToken: (o?: { prompt?: string }) => void; callback: (r: TokenResponse) => void }
type Gis = {
  accounts: {
    oauth2: {
      initTokenClient: (o: { client_id: string; scope: string; login_hint?: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type: string }) => void }) => TokenClient
      initCodeClient: (o: { client_id: string; scope: string; ux_mode: 'popup'; login_hint?: string; state: string; callback: (r: CodeResponse) => void; error_callback?: (e: { type: string }) => void }) => { requestCode: () => void }
    }
  }
}
declare global {
  interface Window {
    google?: Gis
  }
}

let gisLoading: Promise<void> | null = null

export function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  gisLoading ??= new Promise<void>((res, rej) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => res()
    s.onerror = () => {
      gisLoading = null
      rej(new Error('offline'))
    }
    document.head.appendChild(s)
  })
  return gisLoading
}

/**
 * Opens Google's window. Must run from a user gesture (a button press) so the browser allows it.
 * `desktop`: signing in for the Windows app, which keeps the lasting part itself.
 */
export async function webSignIn(hint?: string, desktop = false): Promise<Grant> {
  if (!CLIENT_ID) throw new Error('not configured')
  const [lasting] = await Promise.all([serverReady(), loadGis()])
  const grant = lasting ? await tradeCode(await askCode(CLIENT_ID, hint), desktop) : await askToken(CLIENT_ID, hint)
  // Google's window has a tick box for the Drive folder: without it there is nothing to sync with.
  if (grant.scope && !grant.scope.includes('drive.appdata')) throw new Error('no-drive')
  return grant
}

function askCode(client_id: string, hint?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const state = crypto.randomUUID()
    window.google!.accounts.oauth2
      .initCodeClient({
        client_id,
        scope: SCOPE,
        ux_mode: 'popup',
        state,
        ...(hint ? { login_hint: hint } : {}),
        callback: (r) => (r.code && r.state === state ? resolve(r.code) : reject(new Error(r.error ?? 'no code'))),
        error_callback: (e) => reject(new Error(e.type)),
      })
      .requestCode()
  })
}

function askToken(client_id: string, hint?: string): Promise<Grant> {
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id,
      scope: SCOPE,
      ...(hint ? { login_hint: hint } : {}),
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(r.error ?? 'no token'))
        resolve({ token: r.access_token, expiresIn: r.expires_in ?? 3600, scope: r.scope })
      },
      error_callback: (e) => reject(new Error(e.type)),
    })
    client.requestAccessToken({ prompt: '' })
  })
}
