import { useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react'
import type { Model } from './model'
import type { Horizon } from './config'
import { initialSelection, reducer, StoreContext } from './store'

export function StoreProvider({ model, children, setHorizon }: { model: Model; children: ReactNode; setHorizon?: (horizon: Horizon) => void }) {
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

  const value = useMemo(() => ({ model, sel, dispatch, setHorizon }), [model, sel, setHorizon])
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}
