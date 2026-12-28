// The website's side of api/google.ts: what lets it stay signed in to Google. On a copy of the site
// without that function (GitHub Pages, or before its secret is set) everything here says "no", and
// sign-in works the old way: an hour at a time.
import type { Grant } from './google'

const URL_ = '/api/google'
/** Set while this browser holds a sign-in cookie (scripts can't see the cookie itself). */
const KEPT = 'nous-google-kept'

let ready: Promise<boolean> | null = null
/** Whether the function is there and set up. Asked once; ask early, so a tap opens Google's window at once. */
export function serverReady(): Promise<boolean> {
  ready ??= fetch(URL_)
    .then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? (r.json() as Promise<{ ready?: boolean }>) : null))
    .then((j) => !!j?.ready)
    .catch(() => {
      ready = null
      return false
    })
  return ready
}

type Reply = { token?: string; expiresIn?: number; scope?: string; session?: string | null; kept?: boolean; error?: string }
async function ask(body: object): Promise<Reply & { status: number }> {
  const r = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-NOUS': '1' }, body: JSON.stringify(body) })
  return { ...((await r.json().catch(() => ({}))) as Reply), status: r.status }
}

/** Trades Google's sign-in code for a token. For the Windows app the lasting part comes back too, sealed. */
export async function tradeCode(code: string, desktop: boolean): Promise<Grant> {
  const r = await ask({ do: 'code', code, desktop })
  if (!r.token) throw new Error(r.error ?? 'no token')
  if (r.kept) localStorage.setItem(KEPT, '1')
  return { token: r.token, expiresIn: r.expiresIn ?? 3600, scope: r.scope, session: r.session ?? undefined }
}

/** A fresh token without any window, or null when this browser has to sign in again. */
export async function keptToken(): Promise<Grant | null> {
  if (!localStorage.getItem(KEPT)) return null
  const r = await ask({ do: 'token' })
  if (r.token) return { token: r.token, expiresIn: r.expiresIn ?? 3600 }
  if (r.status !== 401) throw new Error(`Google ${r.error ?? r.status}`)
  localStorage.removeItem(KEPT)
  return null
}

export async function forgetKept() {
  if (!localStorage.getItem(KEPT)) return
  localStorage.removeItem(KEPT)
  await ask({ do: 'forget' }).catch(() => {})
}
