// The guided tour: a few steps, each spotlighting one part of the dashboard. Shown once after the landing page (remembered
// in localStorage), skippable at any step, and replayable from the header's Tour button.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { copy } from '../copy'
import { markTourDone } from '../tour'

/** Steps point at elements by [data-tour] name; a step whose target is missing or hidden is skipped. */
const STEPS = copy.tour.steps

type Rect = { top: number; left: number; width: number; height: number }

const PAD = 6

function targetOf(i: number): Element | null {
  const el = document.querySelector(`[data-tour="${STEPS[i].target}"]`)
  if (!el) return null
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0 ? el : null
}

export function Tour({ onClose }: { onClose: () => void }) {
  // which steps have a visible target, worked out once the dashboard under the tour has painted
  const [steps, setSteps] = useState<number[]>([])
  useEffect(() => {
    const id = requestAnimationFrame(() => setSteps(STEPS.map((_, i) => i).filter((i) => targetOf(i) !== null)))
    return () => cancelAnimationFrame(id)
  }, [])
  const [at, setAt] = useState(0)
  const [rect, setRect] = useState<Rect | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const step = steps[at]

  const finish = useCallback(() => {
    markTourDone()
    onClose()
  }, [onClose])

  const measure = useCallback(() => {
    if (step === undefined) return
    const el = targetOf(step)
    if (!el) return setRect(null)
    const r = el.getBoundingClientRect()
    setRect({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 })
  }, [step])

  useLayoutEffect(measure, [measure])
  useEffect(() => {
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [measure])
  useEffect(() => card.current?.focus(), [at, steps.length])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish()
      else if (e.key === 'ArrowRight') setAt((a) => Math.min(a + 1, steps.length - 1))
      else if (e.key === 'ArrowLeft') setAt((a) => Math.max(a - 1, 0))
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [finish, steps.length])

  if (step === undefined) return null
  const last = at === steps.length - 1
  const { title, body } = STEPS[step]

  // the card sits under the spotlight, or above it when the target fills the lower part of the screen
  const vh = window.innerHeight
  const vw = window.innerWidth
  const cardW = Math.min(340, vw - 32)
  let top = vh / 2 - 90
  let left = vw / 2 - cardW / 2
  if (rect) {
    const below = rect.top + rect.height + 12
    const above = rect.top - 12 - 190
    top = below + 190 < vh ? below : above > 8 ? above : Math.min(vh - 210, rect.top + 24)
    left = Math.min(vw - cardW - 16, Math.max(16, rect.left + rect.width / 2 - cardW / 2))
  }

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label={copy.tour.label}>
      <div className="tour-scrim" onClick={finish} />
      {rect && <div className="tour-spot" style={rect} />}
      <div className="tour-card" ref={card} tabIndex={-1} style={{ top, left, width: cardW }}>
        <p className="tour-count muted">{copy.tour.count(at + 1, steps.length)}</p>
        <h2>{title}</h2>
        <p>{body}</p>
        <div className="tour-actions">
          <button type="button" className="link" onClick={finish}>{copy.tour.skip}</button>
          <span className="tour-nav">
            {at > 0 && <button type="button" className="tour-back" onClick={() => setAt(at - 1)}>{copy.tour.back}</button>}
            <button type="button" className="tour-next" onClick={() => (last ? finish() : setAt(at + 1))}>
              {last ? copy.tour.done : copy.tour.next}
            </button>
          </span>
        </div>
      </div>
    </div>
  )
}
