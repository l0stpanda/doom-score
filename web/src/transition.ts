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
