import { describe, expect, it } from 'vitest'
import { mapsOf, prebakedName } from './prebaked'
import { THEMED_PLANETS } from './assign'
import { ALL_PLANETS } from './registry'

describe('ready-made planet maps', () => {
  // the shipped files, listed by Vite (no file system types in the app's build)
  const files = new Set(Object.keys(import.meta.glob('../../public/planets/*.webp')).map((f) => f.split('/').pop()!))

  it('has an up-to-date image for every catalogue planet (else run npm run prebake)', () => {
    const missing = [...ALL_PLANETS, ...THEMED_PLANETS].map(prebakedName).filter((n) => !files.has(n))
    expect(missing).toEqual([])
  })

  it('keeps no images of old looks', () => {
    const wanted = new Set([...ALL_PLANETS, ...THEMED_PLANETS].map(prebakedName))
    expect([...files].filter((f) => !wanted.has(f))).toEqual([])
  })

  it('stacks the base maps first', () => {
    for (const p of ALL_PLANETS) expect(mapsOf(p).slice(0, 3)).toEqual(['albedo', 'normal', 'orm'])
  })
})
