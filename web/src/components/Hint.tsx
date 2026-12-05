// The one first-time hint on screen: a small bubble by its target. It goes on the next click, key or scroll, or after
// 6 seconds. Which hints were shown is remembered in localStorage (hints.ts); Help can reset them.
import { useEffect } from 'react'
import { copy } from '../copy'
import { useStore } from '../store'

export const HINT_MS = 6000

export function Hint() {
  const { sel, dispatch } = useStore()
  const hint = sel.hint

  useEffect(() => {
    if (!hint) return
    const close = () => dispatch({ type: 'hint', at: null })
    const t = window.setTimeout(close, HINT_MS)
    // listen from the next task, so the interaction that raised the hint does not close it
    const arm = window.setTimeout(() => {
      window.addEventListener('pointerdown', close, true)
      window.addEventListener('keydown', close, true)
      window.addEventListener('wheel', close, true)
    }, 0)
    return () => {
      window.clearTimeout(t)
      window.clearTimeout(arm)
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('keydown', close, true)
      window.removeEventListener('wheel', close, true)
    }
  }, [hint, dispatch])

  if (!hint) return null
  const w = typeof window === 'undefined' ? 1200 : window.innerWidth
  const x = Math.min(w - 130, Math.max(130, hint.x))
  return (
    <div className={`hint${hint.above ? ' above' : ''}`} role="status" data-hint={hint.id} style={{ left: x, top: hint.y }}>
      {copy.hints[hint.id]}
    </div>
  )
}
