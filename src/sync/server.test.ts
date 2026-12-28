// @vitest-environment node
// Staying signed in: our function (api/google.ts), the website (server.ts) and the Windows program
// (desktop/google.cjs) together, with only Google played by a stand-in.
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
// @ts-expect-error plain JavaScript that runs inside the program
import google from '../../desktop/google.cjs'
import { GET, POST } from '../../api/google'
import { forgetKept, keptToken, serverReady, tradeCode } from './server'

const SITE = 'https://nous.test'
type G = Record<string, string>
let asked: G[] = []
let reply: (f: G) => object = () => ({})
let cookie = ''
let headers: Record<string, string> = {}
const store = new Map<string, string>()

vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) })
// a browser on our site: keeps the cookie, and sends it back
const browser = async (url: string, init: RequestInit = {}) => {
  if (url.startsWith('https://oauth2.googleapis.com/token')) {
    const f = Object.fromEntries(new URLSearchParams(String(init.body)))
    asked.push(f)
    return new Response(JSON.stringify(reply(f)))
  }
  const h = new Headers({ ...(init.headers as object), host: 'nous.test', ...(cookie ? { cookie } : {}), ...headers })
  const r = init.method === 'POST' ? await POST(new Request(SITE + '/api/google', { method: 'POST', headers: h, body: init.body })) : GET()
  const set = r.headers.get('set-cookie')
  if (set) cookie = /Max-Age=0;/.test(set) ? '' : set.split(';')[0]
  return r
}
vi.stubGlobal('fetch', browser)

const env = (secret = 's3cret') => {
  process.env.VITE_GOOGLE_CLIENT_ID = 'client'
  process.env.GOOGLE_CLIENT_SECRET = secret
}
declare const process: { env: Record<string, string | undefined> }
afterAll(() => {
  delete process.env.VITE_GOOGLE_CLIENT_ID
  delete process.env.GOOGLE_CLIENT_SECRET
})
beforeEach(() => {
  env()
  asked = []
  cookie = ''
  headers = {}
  store.clear()
  reply = (f) =>
    f.grant_type === 'refresh_token' ? { access_token: `fresh-for-${f.refresh_token}`, expires_in: 3599 } : { access_token: 'first', expires_in: 3599, refresh_token: 'lasting', scope: 'drive.appdata' }
})

describe('staying signed in on the website', () => {
  it('trades the code once, then renews by itself, and never shows the lasting token', async () => {
    expect(await serverReady()).toBe(true)
    expect(await tradeCode('code-1', false)).toMatchObject({ token: 'first', session: undefined })
    expect(asked[0]).toMatchObject({ client_id: 'client', client_secret: 's3cret', code: 'code-1', redirect_uri: 'postmessage' })
    expect(cookie).toMatch(/^nous_google=[\w-]+\.[\w-]+$/)
    expect(cookie).not.toContain('lasting')
    expect(await keptToken()).toMatchObject({ token: 'fresh-for-lasting' })
    expect(await keptToken()).toMatchObject({ token: 'fresh-for-lasting' })
    await forgetKept()
    expect(cookie).toBe('')
    expect(await keptToken()).toBeNull()
  })

  it('uses the page address when Google wants that instead', async () => {
    const ok = reply
    reply = (f) => (f.redirect_uri === 'postmessage' ? { error: 'redirect_uri_mismatch' } : ok(f))
    await tradeCode('code-1', false)
    expect(asked.map((f) => f.redirect_uri)).toEqual(['postmessage', SITE])
  })

  it('asks for a new sign-in only when the permission is really gone', async () => {
    await tradeCode('code-1', false)
    reply = () => ({ error: 'internal_failure' })
    await expect(keptToken()).rejects.toThrow('internal_failure')
    env('another secret') // changed in Google Cloud: the old cookie can't be opened
    expect(await keptToken()).toBeNull()
    env()
    await tradeCode('x', false).catch(() => {})
    reply = () => ({ access_token: 'first', refresh_token: 'lasting' })
    await tradeCode('code-2', false)
    reply = () => ({ error: 'invalid_grant' })
    expect(await keptToken()).toBeNull()
    expect(cookie).toBe('')
  })

  it('refuses other sites, and says no until the secret is set', async () => {
    await tradeCode('code-1', false)
    headers = { origin: 'https://evil.test' }
    await expect(keptToken()).rejects.toThrow('refused')
    headers = { origin: SITE }
    expect(await keptToken()).not.toBeNull()
    const bare = await POST(new Request(SITE + '/api/google', { method: 'POST', headers: { host: 'nous.test', cookie }, body: '{"do":"token"}' }))
    expect(bare.status).toBe(403)
    env('')
    expect(await GET().json()).toEqual({ ready: false })
    expect((await browser('/api/google', { method: 'POST', body: '{}' })).status).toBe(503)
  })
})

describe('staying signed in in the Windows program', () => {
  it('keeps the sign-in encrypted and renews from it', async () => {
    const { mkdtempSync, readFileSync, existsSync } = await import(/* @vite-ignore */ 'node:fs' as string)
    const file = `${mkdtempSync(`${process.env.TEMP ?? '/tmp'}/nous-`)}/google`
    // stands in for Windows' own encryption
    const flip = (b: Uint8Array) => Uint8Array.from(b, (x) => x ^ 0x5a)
    const box = { isEncryptionAvailable: () => true, encryptString: (s: string) => flip(new TextEncoder().encode(s)), decryptString: (b: Uint8Array) => new TextDecoder().decode(flip(b)) }
    const k = google.keeper({ file, box, site: SITE, fetch: (u: string, i: RequestInit) => browser(u, i) })
    expect(await k.token()).toEqual({ error: 'signed-out' })

    const grant = await tradeCode('code-1', true)
    expect(cookie).toBe('') // nothing stays in the browser it was done in
    k.keep(grant.session)
    expect(readFileSync(file, 'utf8')).not.toContain(grant.session)
    expect(await k.token()).toEqual({ token: 'fresh-for-lasting', expiresIn: 3599 })

    reply = () => ({ error: 'invalid_grant' })
    expect(await k.token()).toEqual({ error: 'signed-out' })
    expect(existsSync(file)).toBe(false)
    const offline = google.keeper({ file, box, site: SITE, fetch: () => Promise.reject(new Error('no net')) })
    offline.keep(grant.session)
    expect(await offline.token()).toEqual({ error: 'offline' })
    expect(existsSync(file)).toBe(true)
  })
})
