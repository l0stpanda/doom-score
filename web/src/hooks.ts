import { useEffect, useRef, useState } from 'react'
import type { Team } from './model'
import { currentTheme, type Theme } from './theme'
import { useStore } from './store'

/** Teams in the selected leagues (all leagues when none is selected). */
export function useVisibleTeams(): Team[] {
  const { model, sel } = useStore()
  return model.teams.filter((t) => sel.leagues.size === 0 || sel.leagues.has(t.league))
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
