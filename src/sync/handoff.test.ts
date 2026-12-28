// @vitest-environment node
// The Windows app's Google sign-in: the program's half (desktop/google.cjs) and the site's half together.
import { afterEach, describe, expect, it } from 'vitest'
// @ts-expect-error plain JavaScript that runs inside the program
import google from '../../desktop/google.cjs'
import { handoffUrl, readAsk } from './handoff'

const SITE = 'https://site.test'
const start = (o = {}) => {
  let opened!: (url: URL) => void
  const url = new Promise<URL>((r) => (opened = r))
  const result = google.signIn({ site: SITE, lang: 'en', open: async (u: string) => opened(new URL(u)), ...o }) as Promise<{ token: string; expiresIn: number }>
  result.catch(() => {})
  return { url, result }
}
afterEach(() => google.cancel())

describe('Windows app sign-in', () => {
  it('hands a long token from the page to the program, sealed, once', async () => {
    const s = start({ hint: 'someone+x@example.com' })
    const url = await s.url
    expect(url.origin + url.pathname).toBe(`${SITE}/desktop-sign-in.html`)
    // the port, the code, the key and the account are after the #: never sent to a server
    expect(url.search).toBe('?from=planet-lab')
    const ask = readAsk(url.hash)!
    expect(ask).toMatchObject({ hint: 'someone+x@example.com', lang: 'en' })

    const token = 'ya29.' + 'x'.repeat(1900)
    const to = await handoffUrl(ask, { token, expiresIn: 3599, session: 'iv.box' })
    expect(to.startsWith(`http://127.0.0.1:${ask.port}/?`)).toBe(true)
    expect(to).not.toContain('xxxx')
    const res = await fetch(to)
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('Go back to the NOUS program')
    expect(await s.result).toEqual({ token, expiresIn: 3599, session: 'iv.box' })
    await expect(fetch(to)).rejects.toThrow() // it stopped listening
  })

  it('ignores a wrong code or a box it cannot open, and keeps waiting', async () => {
    const s = start()
    const ask = readAsk((await s.url).hash)!
    const other = readAsk((await s.url).hash.replace(/state=[^&]{4}/, 'state=AAAA'))!
    expect((await fetch(await handoffUrl(other, { token: 'no' }))).status).toBe(404)
    const broken = new URL(await handoffUrl(ask, { token: 'no' }))
    broken.searchParams.set('iv', 'AAAAAAAAAAAAAAAA')
    expect((await fetch(broken)).status).toBe(404)
    expect((await fetch(`http://127.0.0.1:${ask.port}/`)).status).toBe(404)
    expect((await fetch(await handoffUrl(ask, { token: 'yes' }))).status).toBe(200)
    expect((await s.result).token).toBe('yes')
  })

  it('ends when cancelled, when started again, and when the browser cannot open', async () => {
    const a = start()
    await a.url
    const b = start()
    await expect(a.result).rejects.toThrow('cancelled')
    await b.url
    google.cancel()
    await expect(b.result).rejects.toThrow('cancelled')
    await expect(google.signIn({ site: SITE, open: async () => Promise.reject(new Error('no browser')) })).rejects.toThrow('no browser')
  })

  it('refuses an address that did not come from the program', () => {
    expect(readAsk('')).toBeNull()
    expect(readAsk('#port=80&state=' + 'a'.repeat(43) + '&key=' + 'b'.repeat(87))).toBeNull()
    expect(readAsk('#port=5000&state=short&key=' + 'b'.repeat(87))).toBeNull()
    expect(readAsk('#port=5000@evil.test&state=' + 'a'.repeat(43) + '&key=' + 'b'.repeat(87))).toBeNull()
  })
})
