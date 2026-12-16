// While a page change animates (a planet dive), the decorative loops (sky, orbits, planets,
// particles) hold still, so a phone spends every frame on the transition itself. Without this,
// the old page kept changing under the dive, and the phone repainted all of it on every frame.
let until = 0

/** Pause decorative animation for the next `ms` milliseconds. */
export function holdMotion(ms: number) {
  until = Math.max(until, performance.now() + ms)
}

/** True while decorative animation should skip its frames. */
export const motionHeld = () => performance.now() < until
