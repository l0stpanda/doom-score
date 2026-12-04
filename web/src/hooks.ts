import { useEffect, useMemo, useRef, useState } from 'react'
import type { Team } from './model'
import { currentTheme, type Theme } from './theme'
import { useStore } from './store'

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
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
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
