// The Pixel theme's planets: the same 3D planets, drawn small and with few colours, then shown
// with hard square pixels (CSS image-rendering: pixelated), so they read as pixel art.

/** The size of one art pixel, in CSS pixels. */
export const PIXEL = { disc: 3, surface: 4, system: 3, viewer: 4 }

// 4x4 ordered dithering: neighbouring pixels round differently, like hand-placed pixel shading
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5)

/** Few colours with dithering, and hard edges: no half-transparent pixels but a dithered glow. */
export function pixelate(ctx: CanvasRenderingContext2D, w: number, h: number, levels = 6) {
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  const n = levels - 1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const b = BAYER[(y & 3) * 4 + (x & 3)]
      const a = d[i + 3] / 255
      // edges and glow: fully there, or not at all (dithered in between)
      const keep = a + b * 0.9 > 0.5
      d[i + 3] = keep ? 255 : 0
      if (!keep) continue
      for (let c = 0; c < 3; c++) {
        const v = d[i + c] / 255
        d[i + c] = Math.max(0, Math.min(255, Math.round(Math.round(v * n + b) / n * 255)))
      }
    }
  }
  ctx.putImageData(img, 0, 0)
}
