// Runs in the browser (see scripts/prebake-planets.mjs): bakes one catalogue planet with the app's
// own baker and returns its maps stacked in one WebP image.
import { WebGLRenderer } from 'three'
import { PlanetBaker } from '../../src/planet3d/bake'
import { PREBAKED_WIDTH, mapsOf, prebakedName } from '../../src/planet3d/prebaked'
import { ALL_PLANETS } from '../../src/planet3d/registry'

const renderer = new WebGLRenderer({ canvas: document.createElement('canvas') })
const baker = new PlanetBaker(renderer, 1)
const W = PREBAKED_WIDTH, H = W / 2

async function prebake(i: number, quality: number) {
  const p = ALL_PLANETS[i]
  const { targets } = await baker.bakeTargets(p, W)
  const names = mapsOf(p)
  const canvas = new OffscreenCanvas(W, H * names.length)
  const ctx = canvas.getContext('2d')!
  const buf = new Uint8Array(W * H * 4)
  names.forEach((n, k) => {
    const rt = targets[n]
    if (!rt) throw new Error(`${p.id}: no ${n} map`)
    renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf)
    ctx.putImageData(new ImageData(new Uint8ClampedArray(buf), W, H), 0, k * H)
  })
  Object.values(targets).forEach((t) => t?.dispose())
  const blob = await canvas.convertToBlob({ type: 'image/webp', quality })
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  for (let j = 0; j < bytes.length; j += 0x8000) bin += String.fromCharCode(...bytes.subarray(j, j + 0x8000))
  return { name: prebakedName(p), data: btoa(bin) }
}

Object.assign(window, { prebake, planetCount: ALL_PLANETS.length, ready: true })
