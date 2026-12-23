// Watches how fast frames really arrive and says when the device can't keep up, so the 3D parts can
// step down (fewer pixels, fewer frames) by themselves instead of making the whole phone slow. Only
// steady slowness counts: a single long frame (a page opening, a planet being made) does not.
const WINDOW = 30
// At a few frames a second, 30 frames take many seconds: decide sooner on fewer.
const SOON_MS = 2500, SOON_FRAMES = 8

export class Pace {
  private n = 0
  private slow = 0
  private last = 0
  private spent = 0

  /** Call on each frame; true when most of the last frames took longer than `limit` milliseconds. */
  tooSlow(now: number, limit: number): boolean {
    const gap = now - this.last
    const first = this.last === 0
    this.last = now
    if (first) return false
    this.n++
    this.spent += gap
    if (gap > limit) this.slow++
    if (this.n < WINDOW && !(this.spent > SOON_MS && this.n >= SOON_FRAMES)) return false
    const bad = this.slow > this.n * 0.6
    this.n = this.slow = this.spent = 0
    return bad
  }

  /** Forget what was seen (the drawing paused, or something else kept the phone busy). */
  reset() {
    this.n = this.slow = this.last = this.spent = 0
  }
}
