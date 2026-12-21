// Optional backup and sync through the user's own Google Drive (architecture §3–4, decision D14).
// - Scope: drive.appdata only: a hidden folder this app alone can read; no access to other files.
// - No server and no client secret: Google Identity Services token flow in the browser; in the
//   Android app, Google's own sign-in (Google blocks its web sign-in inside app web views).
// - The access token lives in memory only (about an hour) and is never stored.
// - Model: one snapshot file. Sync = download it, merge into the local database
//   (row-level newest-wins by HLC), then upload the merged result. If two devices sync at
//   the same moment one upload can replace the other, but nothing is lost: each device still
//   has its own rows and puts them back on its next sync.
import type { Repo } from '../db/repo'
import { Capacitor } from '@capacitor/core'

const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim()
// The iPhone app signs in with its own (public) iOS client of the same Google Cloud project.
const IOS_CLIENT_ID = (import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID as string | undefined)?.trim()
// drive.appdata: the app's own hidden folder. userinfo email/profile: only to show which account is connected.
const SCOPE = [
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
].join(' ')
const FILE = 'lifeos-sync.json'
const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'

const NATIVE = Capacitor.isNativePlatform()
export const syncConfigured = !!CLIENT_ID

// ---- Android and iPhone apps: Google's native sign-in and authorization (same web client, same scopes) ----
type Social = typeof import('@capgo/capacitor-social-login').SocialLogin
let social: Promise<Social> | null = null
function nativeGoogle() {
  social ??= import('@capgo/capacitor-social-login').then(async ({ SocialLogin }) => {
    await SocialLogin.initialize({ google: { webClientId: CLIENT_ID, iOSClientId: IOS_CLIENT_ID, mode: 'online' } })
    return SocialLogin
  })
  return social
}
async function nativeToken(interactive: boolean): Promise<string> {
  const g = await nativeGoogle()
  if (!interactive) {
    // Once the user has said yes, the phone hands out a fresh token without any window.
    const logged = await g.isLoggedIn({ provider: 'google' }).catch(() => ({ isLoggedIn: false }))
    if (!logged.isLoggedIn) throw new Error('needs-tap')
    const r = await g.getAuthorizationCode({ provider: 'google' }).catch(() => null)
    if (!r?.accessToken) throw new Error('needs-tap')
    return r.accessToken
  }
  const res = await g.login({ provider: 'google', options: { scopes: SCOPE.split(' ') } })
  const t = (res.result as { accessToken?: { token?: string } | null }).accessToken?.token
  if (!t) throw new Error('no token')
  return t
}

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

let token: { value: string; exp: number } | null = null
let gisLoading: Promise<void> | null = null

function loadGis() {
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

export const hasToken = () => !!token && token.exp > Date.now() + 60_000

/**
 * A valid access token. Without a server there is no refresh token, so a new one needs the
 * Google window, which browsers only allow right after a tap: background syncs pass
 * interactive = false and get 'needs-tap' instead of a blocked popup.
 */
async function getToken(interactive = true, hint?: string): Promise<string> {
  if (token && hasToken()) return token.value
  if (!CLIENT_ID) throw new Error('not configured')
  if (NATIVE) {
    const value = await nativeToken(interactive)
    token = { value, exp: Date.now() + 50 * 60_000 }
    return value
  }
  if (!interactive) throw new Error('needs-tap')
  await loadGis()
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      ...(hint ? { login_hint: hint } : {}),
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(r.error ?? 'no token'))
        token = { value: r.access_token, exp: Date.now() + (r.expires_in ?? 3600) * 1000 }
        resolve(r.access_token)
      },
      error_callback: (e) => reject(new Error(e.type)),
    })
    // Must run from a user gesture (a button press) so the browser allows the Google window.
    client.requestAccessToken({ prompt: '' })
  })
}

let mode: { interactive: boolean; hint?: string } = { interactive: true }

async function api(path: string, init: RequestInit = {}, base = API) {
  const tok = await getToken(mode.interactive, mode.hint)
  const res = await fetch(base + path, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${tok}` } })
  if (res.status === 401) token = null
  if (!res.ok) throw new Error(`Drive ${res.status}`)
  return res
}

async function findFile(): Promise<string | null> {
  const q = encodeURIComponent(`name = '${FILE}'`)
  const r = await api(`/files?spaces=appDataFolder&q=${q}&fields=files(id)&pageSize=1`)
  const j = (await r.json()) as { files?: { id: string }[] }
  return j.files?.[0]?.id ?? null
}

export type Account = { email: string; name: string; picture: string }

/** Opens the Google window (call from a tap) and returns the signed-in account. */
export async function signIn(hint?: string): Promise<Account> {
  if (!navigator.onLine) throw new Error('offline')
  await getToken(true, hint)
  const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${token!.value}` } })
  if (!r.ok) throw new Error(`userinfo ${r.status}`)
  const j = (await r.json()) as { email?: string; name?: string; picture?: string }
  return { email: j.email ?? '', name: j.name ?? '', picture: j.picture ?? '' }
}

/** Pull, merge, push. Returns how many rows were read from Drive. */
export async function syncNow(repo: Repo, opts: { interactive?: boolean; hint?: string } = {}): Promise<number> {
  if (!navigator.onLine) throw new Error('offline')
  mode = { interactive: opts.interactive ?? true, hint: opts.hint }
  const id = await findFile()
  let read = 0
  if (id) {
    const remote = await (await api(`/files/${id}?alt=media`)).json()
    read = await repo.mergeAll(remote)
  }
  const body = JSON.stringify(await repo.exportAll({ forSync: true }))
  if (id) {
    await api(`/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body }, UPLOAD)
  } else {
    const boundary = 'lifeos' + Math.random().toString(36).slice(2)
    const meta = JSON.stringify({ name: FILE, parents: ['appDataFolder'], mimeType: 'application/json' })
    const multipart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`
    await api(`/files?uploadType=multipart`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: multipart }, UPLOAD)
  }
  return read
}

/** Forgets the token and revokes the app's access. The copy in Drive stays until the user removes it. */
export async function disconnect() {
  const t = token?.value
  token = null
  if (NATIVE) {
    if (t) await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(t)}`, { method: 'POST' }).catch(() => {})
    await (await nativeGoogle()).logout({ provider: 'google' }).catch(() => {})
    return
  }
  if (t && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(t)
}
