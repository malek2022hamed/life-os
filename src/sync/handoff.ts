// The site's half of the Windows app's sign-in: read what the program asked for, and seal the token
// so that only that program can open it. The other half is desktop/google.cjs.

/** What the program puts after the # of the page's address (the browser never sends that part to a server). */
export type Ask = { port: number; state: string; key: string; hint?: string; lang: 'ar' | 'en' }

export function readAsk(hash: string): Ask | null {
  const q = new URLSearchParams(hash.replace(/^#/, ''))
  const port = Number(q.get('port'))
  const state = q.get('state') ?? ''
  const key = q.get('key') ?? ''
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return null
  if (!/^[\w-]{20,100}$/.test(state) || !/^[\w-]{80,100}$/.test(key)) return null
  return { port, state, key, hint: q.get('hint') || undefined, lang: q.get('lang') === 'en' ? 'en' : 'ar' }
}

const b64 = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
const unb64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const EC = { name: 'ECDH', namedCurve: 'P-256' }

/** The address on this computer (127.0.0.1) that gives the sealed token to the waiting program. */
export async function handoffUrl(ask: Ask, data: unknown): Promise<string> {
  const theirs = await crypto.subtle.importKey('raw', unb64(ask.key), EC, false, [])
  const mine = await crypto.subtle.generateKey(EC, false, ['deriveKey'])
  const secret = await crypto.subtle.deriveKey({ name: 'ECDH', public: theirs }, mine.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const box = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, secret, new TextEncoder().encode(JSON.stringify(data)))
  const q = new URLSearchParams({ state: ask.state, key: b64(await crypto.subtle.exportKey('raw', mine.publicKey)), iv: b64(iv), box: b64(box) })
  return `http://127.0.0.1:${ask.port}/?${q}`
}
