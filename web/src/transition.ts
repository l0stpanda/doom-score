// Card open/close and route changes: the View Transitions API where the browser has it, else the CSS fallback
// (a 200 ms slide in index.css). Skipped under reduced motion.
import { flushSync } from 'react-dom'

type VT = { startViewTransition?: (cb: () => void) => unknown }

export function withTransition(update: () => void) {
  const d = document as unknown as VT
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (!d.startViewTransition || reduce) return update()
  d.startViewTransition(() => flushSync(update))
}

/** How long the stage glides (map camera, chart squeezing for the team panel), with ease() below. */
export const ZOOM_MS = 500

/** cubic-bezier(0.65, 0, 0.35, 1), the marks' CSS easing, for motion drawn in JS (the map camera) to keep step. */
export function ease(t: number): number {
  if (t <= 0) return 0
  if (t >= 1) return 1
  const [x1, y1, x2, y2] = [0.65, 0, 0.35, 1]
  const bez = (u: number, a: number, b: number) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3
  // solve x(u) = t by bisection (monotone curve), then return y(u)
  let lo = 0
  let hi = 1
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (bez(mid, x1, x2) < t) lo = mid
    else hi = mid
  }
  return bez((lo + hi) / 2, y1, y2)
}
