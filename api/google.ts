// The only server code NOUS has: a Vercel function that keeps the website and the Windows app signed in.
//
// Google lets a page stay signed in past one hour only through a server that knows the client's
// secret. This does that and nothing else: it trades the sign-in code for tokens, and later the
// long-lived one for fresh one-hour tokens. The person's data never comes here: the app talks to
// Drive directly. Nothing is stored or logged: the long-lived token goes back to the person's own
// device, sealed with a key made from the secret, so it is of no use to anyone who finds it
// (the website keeps it in a cookie that page scripts can't read, the Windows app in a file that
// Windows encrypts for the account).
//
// Needs GOOGLE_CLIENT_SECRET (Vercel → Settings → Environment Variables). Without it GET answers
// { ready: false } and the app signs in the old way, for an hour at a time.

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}
const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const COOKIE = 'nous_google'
const KEEP = 180 * 24 * 3600 // Google forgets a sign-in unused for six months; each use renews this

const client = () => ({ id: env.VITE_GOOGLE_CLIENT_ID?.trim() ?? '', secret: env.GOOGLE_CLIENT_SECRET?.trim() ?? '' })

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

async function sealKey() {
  const bits = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`nous-session-v1:${client().secret}`))
  return crypto.subtle.importKey('raw', bits, 'AES-GCM', false, ['encrypt', 'decrypt'])
}
async function seal(text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await sealKey(), new TextEncoder().encode(text)))
  return `${b64(iv)}.${b64(box)}`
}
async function unseal(session: string): Promise<string | null> {
  try {
    const [iv, box] = session.split('.').map(unb64)
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await sealKey(), box))
  } catch {
    return null // not ours, or the secret was changed: sign in again
  }
}

const cookie = (value: string, age: number) => `${COOKIE}=${value}; Path=/api/google; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`
const readCookie = (req: Request) => new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w.-]+)`).exec(req.headers.get('cookie') ?? '')?.[1] ?? null

function answer(body: unknown, status = 200, setCookie?: string) {
  const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  if (setCookie) headers.set('Set-Cookie', setCookie)
  return new Response(JSON.stringify(body), { status, headers })
}

type Tokens = { access_token?: string; expires_in?: number; refresh_token?: string; scope?: string; error?: string }
async function google(fields: Record<string, string>): Promise<Tokens> {
  const { id, secret } = client()
  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: id, client_secret: secret, ...fields }).toString(),
    signal: AbortSignal.timeout(8000),
  })
  return (await r.json()) as Tokens
}

export function GET() {
  const { id, secret } = client()
  return answer({ ready: !!(id && secret) })
}

export async function POST(req: Request) {
  const { id, secret } = client()
  if (!id || !secret) return answer({ error: 'not-ready' }, 503)
  // Another site can't send this header without asking first, and nobody here says yes.
  const origin = req.headers.get('origin')
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? new URL(req.url).host
  if (req.headers.get('x-nous') !== '1' || (origin && origin.replace(/^https?:\/\//, '') !== host)) return answer({ error: 'refused' }, 403)
  const ask = (await req.json().catch(() => ({}))) as { do?: string; code?: string; desktop?: boolean; session?: string }

  try {
    if (ask.do === 'code' && typeof ask.code === 'string' && ask.code.length < 2000) {
      let t: Tokens = {}
      // The name of Google's popup flow, then the page's own address, which its newer documents use.
      for (const redirect_uri of ['postmessage', `https://${host}`]) {
        t = await google({ grant_type: 'authorization_code', code: ask.code, redirect_uri })
        if (t.error !== 'redirect_uri_mismatch') break
      }
      if (!t.access_token) return answer({ error: t.error ?? 'google' }, 502)
      const grant = { token: t.access_token, expiresIn: t.expires_in ?? 3600, scope: t.scope ?? '' }
      const session = t.refresh_token ? await seal(t.refresh_token) : null
      if (ask.desktop) return answer({ ...grant, session })
      return answer({ ...grant, kept: !!session }, 200, session ? cookie(session, KEEP) : undefined)
    }

    const session = ask.session ?? readCookie(req)
    const refresh = session ? await unseal(session) : null
    if (ask.do === 'token') {
      if (!refresh) return answer({ error: 'signed-out' }, 401, cookie('', 0))
      const t = await google({ grant_type: 'refresh_token', refresh_token: refresh })
      if (t.error === 'invalid_grant') return answer({ error: 'signed-out' }, 401, cookie('', 0))
      if (!t.access_token) return answer({ error: t.error ?? 'google' }, 502)
      return answer({ token: t.access_token, expiresIn: t.expires_in ?? 3600 }, 200, ask.session ? undefined : cookie(session!, KEEP))
    }
    // Signing out here only. Taking the permission back at Google would sign out every device.
    if (ask.do === 'forget') return answer({ ok: true }, 200, cookie('', 0))
    return answer({ error: 'bad-request' }, 400)
  } catch {
    return answer({ error: 'google-unreachable' }, 502)
  }
}
