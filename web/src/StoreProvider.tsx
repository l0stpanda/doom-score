import { useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react'
import type { Model } from './model'
import { initialSelection, reducer, StoreContext, YOUR_TEAM_KEY } from './store'

export function StoreProvider({ model, children }: { model: Model; children: ReactNode }) {
  const [sel, dispatch] = useReducer(reducer, model, initialSelection)

  // ?team= follows the open card, ?view= the stage mode; the first render keeps the URL it arrived with
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const url = new URL(window.location.href)
    if (sel.selected) url.searchParams.set('team', sel.selected)
    else url.searchParams.delete('team')
    if (sel.view === 'map') url.searchParams.set('view', 'map')
    else url.searchParams.delete('view')
    if (sel.story) url.searchParams.set('story', sel.story)
    else url.searchParams.delete('story')
    if (url.href !== window.location.href) window.history.replaceState(null, '', url)
  }, [sel.selected, sel.view, sel.story])

  // your team is remembered on this device
  useEffect(() => {
    try {
      if (sel.yourTeam) localStorage.setItem(YOUR_TEAM_KEY, sel.yourTeam)
      else localStorage.removeItem(YOUR_TEAM_KEY)
    } catch {
      /* private mode */
    }
  }, [sel.yourTeam])

  const value = useMemo(() => ({ model, sel, dispatch }), [model, sel])
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
