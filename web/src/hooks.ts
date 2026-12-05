import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { anchorHint, hintSeen, HOVER_HINT_GAP, markHintSeen, type HintId } from './hints'
import type { Team } from './model'
import { storyTeams } from './storylines'
import { currentTheme, type Theme } from './theme'
import { useStore } from './store'
import { ease, ZOOM_MS } from './transition'

/** Teams in the selected leagues (all leagues when none is selected). */
export function useVisibleTeams(): Team[] {
  const { model, sel } = useStore()
  // stable between renders, so layouts and the map's heat surface only recompute when the filter changes
  return useMemo(() => model.teams.filter((t) => sel.leagues.size === 0 || sel.leagues.has(t.league)), [model, sel.leagues])
}

/** Rendered width of an element, so charts draw 1 SVG unit = 1 CSS pixel (marks stay their stated size). */
export function useWidth<E extends HTMLElement>(fallback: number) {
  const ref = useRef<E>(null)
  const [w, setW] = useState(fallback)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => {
      const cw = Math.round(e.contentRect.width)
      if (cw > 0) setW(cw)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

/** The current theme; re-renders when the header toggle changes it. */
export function useTheme(): Theme {
  const [t, setT] = useState<Theme>(currentTheme)
  useEffect(() => {
    const mo = new MutationObserver(() => setT(currentTheme()))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => mo.disconnect()
  }, [])
  return t
}

/** Rendered size of an element (falls back to the given size where layout isn't measured, e.g. tests). */
export function useSize<E extends HTMLElement>(fallbackW: number, fallbackH: number) {
  const ref = useRef<E>(null)
  const [size, setSize] = useState({ w: fallbackW, h: fallbackH })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    // measured before the first paint, so nothing is drawn (or painted) at the fallback size
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) setSize({ w: Math.round(r.width), h: Math.round(r.height) })
    const ro = new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width)
      const h = Math.round(e.contentRect.height)
      if (w > 0 && h > 0) setSize((s) => (s.w === w && s.h === h ? s : { w, h }))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, size.w, size.h] as const
}

/** True when the visitor asked for reduced motion: mode switches and the card then change instantly. */
export function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)'
  const [r, setR] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches)
  useEffect(() => {
    const q = window.matchMedia?.(query)
    if (!q) return
    const on = () => setR(q.matches)
    q.addEventListener?.('change', on)
    return () => q.removeEventListener?.('change', on)
  }, [])
  return r
}

/** Show a first-time hint by an element: once ever, and only when no other hint is on screen. */
export function useShowHint() {
  const { sel, dispatch } = useStore()
  const busy = sel.hint !== null
  return (id: HintId, el: Element | null | undefined) => {
    if (busy || !el || hintSeen(id)) return
    markHintSeen(id)
    dispatch({ type: 'hint', at: anchorHint(id, el, id === 'hover' ? HOVER_HINT_GAP : 0) })
  }
}

/** The active storyline's teams among the visible ones (null when no storyline is on). */
export function useStoryTeams(): Set<string> | null {
  const { model, sel } = useStore()
  const visible = useVisibleTeams()
  return useMemo(() => (sel.story ? new Set(storyTeams(model, visible, sel.story).map((t) => t.id)) : null), [model, visible, sel.story])
}

/** A number that glides to `target` over ZOOM_MS on the marks' easing when `glide` is on (else jumps there). */
export function useGlide(target: number, glide: boolean): number {
  const [v, setV] = useState(target)
  const live = useRef(target)
  useEffect(() => {
    const from = live.current
    if (!glide || from === target) {
      live.current = target
      setV(target)
      return
    }
    let raf = 0
    const t0 = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ZOOM_MS)
      live.current = from + (target - from) * ease(t)
      setV(live.current)
      if (t < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, glide])
  return glide ? v : target
}
