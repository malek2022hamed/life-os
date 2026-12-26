// Google's web sign-in (Google Identity Services, token flow): used by the site itself, and by the
// page that signs in for the Windows app (desktop-sign-in.html). No client secret, no server.
export const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim()
// drive.appdata: the app's own hidden folder. userinfo email/profile: only to show which account is connected.
export const SCOPE = [
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
].join(' ')

/** What Google hands out: an access token and how many seconds it lasts. */
export type Grant = { token: string; expiresIn: number }

type TokenResponse = { access_token?: string; expires_in?: number; error?: string }
type TokenClient = { requestAccessToken: (o?: { prompt?: string }) => void; callback: (r: TokenResponse) => void }
type Gis = {
  accounts: {
    oauth2: {
      initTokenClient: (o: { client_id: string; scope: string; login_hint?: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type: string }) => void }) => TokenClient
      revoke: (token: string, done?: () => void) => void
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

/** Opens Google's window. Must run from a user gesture (a button press) so the browser allows it. */
export async function webSignIn(hint?: string): Promise<Grant> {
  if (!CLIENT_ID) throw new Error('not configured')
  await loadGis()
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      ...(hint ? { login_hint: hint } : {}),
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(r.error ?? 'no token'))
        resolve({ token: r.access_token, expiresIn: r.expires_in ?? 3600 })
      },
      error_callback: (e) => reject(new Error(e.type)),
    })
    client.requestAccessToken({ prompt: '' })
  })
}
