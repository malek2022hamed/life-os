import { describe, expect, it } from 'vitest'
import { Pace } from './pace'

const run = (p: Pace, gaps: number[], limit = 30) => {
  let t = 1000
  return gaps.map((g) => p.tooSlow((t += g), limit)).filter(Boolean).length
}

describe('Pace', () => {
  it('says nothing while frames arrive in time, even with a few long ones', () => {
    expect(run(new Pace(), Array.from({ length: 200 }, (_, i) => (i % 20 === 0 ? 400 : 16)))).toBe(0)
  })
  it('notices steady slowness, once per window', () => {
    expect(run(new Pace(), Array.from({ length: 61 }, () => 60))).toBe(2)
  })
  it('decides sooner when frames are very slow', () => {
    expect(run(new Pace(), Array.from({ length: 10 }, () => 300))).toBe(1)
  })
  it('starts over after a reset', () => {
    const p = new Pace()
    run(p, Array.from({ length: 25 }, () => 60))
    p.reset()
    expect(run(p, Array.from({ length: 25 }, () => 60))).toBe(0)
  })
})
