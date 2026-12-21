// The Android app (Capacitor) runs the same web code from files inside the APK.
// A few things work differently there; this module keeps those differences in one place.
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'

export const isNative = Capacitor.isNativePlatform()

/** Light or dark icons in the status and navigation bars, to match the theme. */
export function setBarsFor(mode: 'dark' | 'light') {
  if (!isNative) return
  SystemBars.setStyle({ style: mode === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {})
}

/**
 * Saves a text file. On the web it downloads; in the app it opens Android's share sheet,
 * so the backup can go to Files, Google Drive, email… wherever the user picks.
 */
export async function saveTextFile(name: string, text: string, title: string) {
  if (!isNative) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    return
  }
  const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 })
  await Share.share({ title, files: [uri] })
}

/** Saves any file (a ZIP, an image…): a download on the web, the share sheet in the app. */
export async function saveBlobFile(name: string, blob: Blob, title: string) {
  if (!isNative) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
    return
  }
  const data = await blobToBase64(blob)
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
  const { uri } = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache })
  await Share.share({ title, files: [uri] })
}

/** A Blob as base64 (no "data:" prefix). */
export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((ok, fail) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, ''))
    r.onerror = () => fail(r.error)
    r.readAsDataURL(blob)
  })
}

/** base64 (no prefix) back to bytes. */
export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}
