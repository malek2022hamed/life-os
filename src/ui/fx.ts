// How much decoration this device draws. "Smooth" (phones and tablets by default) keeps the look but
// not the work: the sky is painted once instead of 30 times a second, nothing is frosted (each frosted
// card blurs what is behind it again on every frame), and small planets and particles take fewer
// frames and stop while you scroll. Measured on a slowed-down phone profile, the moving full-screen
// sky alone took Today from about 58 frames a second to 4.
import { usePrefs, type Effects } from '../state/prefs'

const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches

export const isSmooth = (e: Effects) => (e === 'auto' ? touch : e === 'smooth')
/** Outside React. */
export const smoothNow = () => isSmooth(usePrefs.getState().effects)
export const useSmooth = () => usePrefs((p) => isSmooth(p.effects))

/** Mirrors the choice onto <html data-fx="smooth"> for the stylesheet. */
export function applyFx(e: Effects) {
  if (isSmooth(e)) document.documentElement.dataset.fx = 'smooth'
  else delete document.documentElement.dataset.fx
}
