// Google sign-in for the Windows app, the program's half (the site's half: src/sync/desktop-page.ts).
// 1. Listen on this computer only (127.0.0.1, a free port) and make a one-time key and a one-time code.
// 2. Open our sign-in page in the person's own browser, with those after the # of its address.
// 3. The page sends the token to that port, sealed with the key. Open it, answer, stop listening.
// The token is handed to the app's window and kept in memory only, like on the site.
const http = require('node:http')
const { webcrypto, randomBytes, timingSafeEqual } = require('node:crypto')

const { subtle } = webcrypto
const EC = { name: 'ECDH', namedCurve: 'P-256' }
const WAIT = 5 * 60_000
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

const DONE = {
  ar: ['تم', 'ارجع لبرنامج NOUS، وتقدر تقفل الصفحة دي.'],
  en: ['Done', 'Go back to the NOUS program. You can close this page.'],
}
const page = (lang) => {
  const [title, body] = DONE[lang]
  return `<!doctype html><html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>NOUS</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#05060d;color:#e9ebf7;font:17px/1.65 system-ui,'Segoe UI',sans-serif;text-align:center}h1{font-size:30px;margin:0 0 6px}p{margin:0;color:#b7bedb}</style>
<main><h1>${title}</h1><p>${body}</p></main></html>`
}

let stop = null
/** Ends a sign-in that is still waiting (the person pressed Cancel, or started another one). */
const cancel = () => stop?.(new Error('cancelled'))

/** Resolves with { token, expiresIn }. `open` opens an address in the person's browser. */
async function signIn({ site, open, hint = '', lang = 'ar' }) {
  cancel()
  const keys = await subtle.generateKey(EC, false, ['deriveKey'])
  const state = randomBytes(32).toString('base64url')
  const key = Buffer.from(await subtle.exportKey('raw', keys.publicKey)).toString('base64url')

  const unseal = async (q) => {
    const theirs = await subtle.importKey('raw', Buffer.from(q.get('key') ?? '', 'base64url'), EC, false, [])
    const secret = await subtle.deriveKey({ name: 'ECDH', public: theirs }, keys.privateKey, { name: 'AES-GCM', length: 256 }, false, ['decrypt'])
    const iv = Buffer.from(q.get('iv') ?? '', 'base64url')
    const data = JSON.parse(Buffer.from(await subtle.decrypt({ name: 'AES-GCM', iv }, secret, Buffer.from(q.get('box') ?? '', 'base64url'))).toString())
    if (typeof data.token !== 'string' || !data.token) throw new Error('no token')
    return { token: data.token, expiresIn: Number(data.expiresIn) || 3600 }
  }

  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      const refuse = () => res.writeHead(404, { Connection: 'close' }).end()
      // only the exact address we gave out, with the one-time code (a site cannot reach us under another name)
      if (req.method !== 'GET' || req.headers.host !== `127.0.0.1:${server.address()?.port}`) return refuse()
      const url = new URL(req.url, 'http://127.0.0.1')
      if (url.pathname !== '/' || !same(url.searchParams.get('state') ?? '', state)) return refuse()
      const grant = await unseal(url.searchParams).catch(() => null)
      if (!grant) return refuse()
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
        'Referrer-Policy': 'no-referrer',
        Connection: 'close',
      })
      res.end(page(lang), () => finish(null, grant))
    })
    const finish = (err, grant) => {
      if (stop !== finish) return
      stop = null
      clearTimeout(timer)
      server.close()
      if (err) reject(err)
      else resolve(grant)
    }
    const timer = setTimeout(() => finish(new Error('cancelled')), WAIT)
    stop = finish
    server.on('error', finish)
    server.listen(0, '127.0.0.1', () => {
      const ask = new URLSearchParams({ port: String(server.address().port), state, key, lang, ...(hint ? { hint } : {}) })
      // "planet-lab" in the address: a copy of the site saved for offline use by an older version answers
      // every unknown page with the app itself, except addresses with these words. Keep it.
      Promise.resolve(open(`${site}/desktop-sign-in.html?from=planet-lab#${ask}`)).catch(finish)
    })
  })
}

module.exports = { signIn, cancel }
