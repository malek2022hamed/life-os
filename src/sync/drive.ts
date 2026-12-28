// Optional backup and sync through the user's own Google Drive (architecture §3–4, decision D14).
// - Scope: drive.appdata only: a hidden folder this app alone can read; no access to other files.
// - Signing in happens once per device. After that each device gets fresh one-hour tokens by itself:
//   the phone from Google Play services (or the iPhone's own Google sign-in), the website and the
//   Windows app through one small function that keeps nothing (api/google.ts).
// - The access token lives in memory only (about an hour) and is never stored.
// - Model: one snapshot file. Sync = look at the file's fingerprint; if another device changed it,
//   take in what is newer (row-level newest-wins by HLC); if this device has something the file
//   lacks, upload everything. Mostly there is nothing to do, and that costs one tiny request.
//   If two devices upload at the same moment one can replace the other, but nothing is lost: the
//   other device sees rows missing from the file and puts them back.
import type { Repo, SyncState } from '../db/repo'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { DESKTOP, desktopSignIn, desktopToken, forgetDesktop } from './desktop'
import { CLIENT_ID, SCOPE, webSignIn, type Grant } from './google'
import { forgetKept, keptToken } from './server'

// The iPhone app signs in with its own (public) iOS client of the same Google Cloud project.
const IOS_CLIENT_ID = (import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID as string | undefined)?.trim()
const FILE = 'lifeos-sync.json'
const API = 'https://www.googleapis.com/drive/v3'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3'
/** Everything is compared row by row at least this often, whatever the fingerprint says. */
const FULL_EVERY = 6 * 3600_000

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
/** Android: asks Google Play services for a token, with no window (GoogleTokenPlugin.java). */
const GoogleToken = registerPlugin<{ get: (o: { email: string; scopes: string[]; stale?: string }) => Promise<{ token: string }> }>('GoogleToken')

async function quietNative(hint?: string): Promise<string> {
  // Rejects with 'needs-tap' when the person has to say yes again, 'offline' when Google can't be reached.
  if (Capacitor.getPlatform() === 'android') return (await GoogleToken.get({ email: hint ?? '', scopes: SCOPE.split(' '), stale })).token
  // The iPhone's Google sign-in restores itself and renews its token.
  const g = await nativeGoogle()
  const logged = await g.isLoggedIn({ provider: 'google' }).catch(() => ({ isLoggedIn: false }))
  const r = logged.isLoggedIn ? await g.getAuthorizationCode({ provider: 'google' }).catch(() => null) : null
  if (!r?.accessToken) throw new Error('needs-tap')
  return r.accessToken
}
async function nativeToken(interactive: boolean, hint?: string): Promise<string> {
  try {
    return await quietNative(hint)
  } catch (e) {
    if (!interactive || (e as Error).message !== 'needs-tap') throw e
  }
  const res = await (await nativeGoogle()).login({ provider: 'google', options: { scopes: SCOPE.split(' ') } })
  const t = (res.result as { accessToken?: { token?: string } | null }).accessToken?.token
  if (!t) throw new Error('no token')
  return t
}

let token: { value: string; exp: number } | null = null
/** The last token Google refused: Play services must not hand the same one out again. */
let stale: string | undefined
const hasToken = () => !!token && token.exp > Date.now() + 60_000

/**
 * A valid access token. First without any window. Only when that is not possible, and only for a
 * tap (interactive), Google's window opens; background syncs get 'needs-tap' instead.
 */
async function getToken(interactive = true, hint?: string): Promise<string> {
  if (token && hasToken()) return token.value
  if (!CLIENT_ID) throw new Error('not configured')
  let grant: Grant | null
  if (NATIVE) grant = { token: await nativeToken(interactive, hint), expiresIn: 50 * 60 }
  else grant = await (DESKTOP ? desktopToken() : keptToken())
  if (!grant && !interactive) throw new Error('needs-tap')
  grant ??= await (DESKTOP ? desktopSignIn(hint) : webSignIn(hint))
  token = { value: grant.token, exp: Date.now() + grant.expiresIn * 1000 }
  return grant.token
}

let mode: { interactive: boolean; hint?: string } = { interactive: true }

async function api(path: string, init: RequestInit = {}, base = API): Promise<Response> {
  for (let again = false; ; again = true) {
    const tok = await getToken(mode.interactive, mode.hint)
    const res = await fetch(base + path, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${tok}` } })
    if (res.ok) return res
    if (res.status === 401) {
      token = null
      stale = tok
      if (!again) continue
    }
    throw new Error(`Drive ${res.status}`)
  }
}

type Remote = { id: string; md5: string }
const remote = (f: { id: string; md5Checksum?: string }): Remote => ({ id: f.id, md5: f.md5Checksum ?? '' })

/** The oldest file with our name, so that devices which made one at the same moment settle on the same one. */
async function findFile(): Promise<Remote | null> {
  const q = encodeURIComponent(`name = '${FILE}'`)
  const r = await api(`/files?spaces=appDataFolder&q=${q}&orderBy=createdTime&fields=files(id,md5Checksum)&pageSize=1`)
  const j = (await r.json()) as { files?: { id: string; md5Checksum?: string }[] }
  return j.files?.[0] ? remote(j.files[0]) : null
}
async function look(id: string): Promise<Remote | null> {
  try {
    return remote(await (await api(`/files/${id}?fields=id,md5Checksum`)).json())
  } catch (e) {
    if ((e as Error).message !== 'Drive 404') throw e
    return findFile() // removed (Drive → Manage apps → Delete hidden app data)
  }
}

async function upload(id: string | null, body: string): Promise<Remote | null> {
  if (id) return remote(await (await api(`/files/${id}?uploadType=media&fields=id,md5Checksum`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body }, UPLOAD)).json())
  const boundary = 'lifeos' + Math.random().toString(36).slice(2)
  const meta = JSON.stringify({ name: FILE, parents: ['appDataFolder'], mimeType: 'application/json' })
  const multipart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`
  await api(`/files?uploadType=multipart`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: multipart }, UPLOAD)
  return null // the next sync looks for it by name, in case another device made one just now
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

export type SyncResult = {
  /** Rows taken in from other devices. */
  applied: number
  /** Whether anything was downloaded or uploaded. */
  moved: boolean
  /** Size of the last upload, in characters (0: nothing was uploaded). */
  size: number
}

/** Look, take in, hand over. `onWork` runs once, when there is something to download or upload. */
export async function syncNow(repo: Repo, opts: { interactive?: boolean; hint?: string; onWork?: () => void } = {}): Promise<SyncResult> {
  if (!navigator.onLine) throw new Error('offline')
  mode = { interactive: opts.interactive ?? true, hint: opts.hint }
  const who = opts.hint ?? ''
  const known = await repo.getSyncState()
  const st: SyncState = known?.who === who ? known : { who, id: '', md5: '', mark: '', full: 0 }
  // the clock may have been moved back since: then compare everything too
  const full = mode.interactive || !st.id || Math.abs(Date.now() - st.full) > FULL_EVERY

  const file = await (full ? findFile() : look(st.id))
  // read before anything else, so a change made while we work is seen by the next sync
  const mark = await repo.ownMark()
  const res: SyncResult = { applied: 0, moved: false, size: 0 }
  const work = () => {
    if (!res.moved) opts.onWork?.()
    res.moved = true
  }

  let ahead = !file || mark > st.mark
  if (file && (full || !file.md5 || file.md5 !== st.md5)) {
    work()
    const theirs: unknown = await (await api(`/files/${file.id}?alt=media`)).json()
    const r = await repo.reconcile(theirs)
    res.applied = r.applied
    ahead = r.ahead
  }
  let now = file
  if (ahead) {
    work()
    const body = JSON.stringify(await repo.exportAll({ forSync: true }))
    now = await upload(file?.id ?? null, body)
    res.size = body.length
  }
  if (now && (full || now.id !== st.id || now.md5 !== st.md5 || mark !== st.mark)) {
    await repo.setSyncState({ who, id: now.id, md5: now.md5, mark, full: full ? Date.now() : st.full })
  }
  return res
}

/**
 * Signs out on this device: it forgets its tokens. The copy in Drive stays, and so do the other
 * devices (taking the app's permission back at Google would sign all of them out).
 */
export async function disconnect() {
  token = null
  if (NATIVE) await (await nativeGoogle()).logout({ provider: 'google' }).catch(() => {})
  else await (DESKTOP ? forgetDesktop() : forgetKept())
}
