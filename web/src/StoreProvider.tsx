import { useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react'
import type { Model } from './model'
import { initialSelection, reducer, StoreContext } from './store'

export function StoreProvider({ model, children }: { model: Model; children: ReactNode }) {
  const [sel, dispatch] = useReducer(reducer, model, initialSelection)

  // ?team=<team_id> follows the selected team; the first render keeps the URL it arrived with
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const url = new URL(window.location.href)
    if (sel.selected) url.searchParams.set('team', sel.selected)
    else url.searchParams.delete('team')
    if (url.href !== window.location.href) window.history.replaceState(null, '', url)
  }, [sel.selected])

  // #section follows the story section in view (not on team pages)
  useEffect(() => {
    if (window.location.pathname.startsWith('/team/')) return
    const url = new URL(window.location.href)
    url.hash = sel.section === 'pick' ? '' : sel.section
    if (url.href !== window.location.href) window.history.replaceState(null, '', url)
  }, [sel.section])

  const value = useMemo(() => ({ model, sel, dispatch }), [model, sel])
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
