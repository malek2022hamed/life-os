// Building a shader takes a graphics driver 50 to 400 ms. three.js waits for it the first time
// something is drawn, and the whole page stands still meanwhile: that was the stutter when Spaces or
// a planet opened on a laptop. warm() lets the driver build in the background and waits without
// blocking; draw only after it.
import type { Camera, Object3D, Scene, WebGLRenderer } from 'three'

/** Call once on a new renderer: asking for the build log makes the page wait for the driver. */
export function quietShaders(r: WebGLRenderer) {
  r.debug.checkShaderErrors = import.meta.env.DEV
}

/** Resolves when everything in `what` can be drawn (lit as part of `scene`) without a stall. */
export async function warm(r: WebGLRenderer, what: Object3D, camera: Camera, scene?: Scene) {
  await Promise.race([
    r.compileAsync(what as Scene, camera, scene ?? null),
    // never wait for ever: drawing then blocks for what is left, as it always did
    new Promise((done) => setTimeout(done, 5000)),
  ])
}

// The solar system on screen loads before the small planets around it (pool.ts waits for it), but
// never for more than a few seconds.
let waitUntil = 0
export function putSystemFirst(on: boolean) {
  waitUntil = on ? performance.now() + 4000 : 0
}
export const systemFirst = () => performance.now() < waitUntil

/** Resolves once `held()` is false: heavy work starts after a page change has finished moving. */
export async function calm(held: () => boolean) {
  await null // the page that just opened says so in the same turn
  while (held()) await new Promise((done) => setTimeout(done, 40))
}
