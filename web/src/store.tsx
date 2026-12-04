// One selection store. Views read and write only this, never each other.
import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react'
import type { Model } from './model'

export interface Selection {
  selected: string | null // team_id in the drawer / team panel
  hovered: string | null
  leagues: Set<string> // empty = all leagues
  region: string | null
  yourTeam: string | null
  section: string // story section in view (drives the progress rail and the URL hash)
}

type Action =
  | { type: 'select'; id: string | null }
  | { type: 'hover'; id: string | null }
  | { type: 'toggleLeague'; league: string }
  | { type: 'clearFilters' }
  | { type: 'region'; id: string | null }
  | { type: 'yourTeam'; id: string | null }
  | { type: 'section'; id: string }

function reducer(s: Selection, a: Action): Selection {
  switch (a.type) {
    case 'select':
      return { ...s, selected: a.id }
    case 'hover':
      return s.hovered === a.id ? s : { ...s, hovered: a.id }
    case 'toggleLeague': {
      const leagues = new Set(s.leagues)
      if (leagues.has(a.league)) leagues.delete(a.league)
      else leagues.add(a.league)
      return { ...s, leagues }
    }
    case 'clearFilters':
      return { ...s, leagues: new Set(), region: null }
    case 'region':
      return { ...s, region: a.id }
    case 'yourTeam':
      return { ...s, yourTeam: a.id }
    case 'section':
      return s.section === a.id ? s : { ...s, section: a.id }
  }
}

interface Ctx {
  model: Model
  sel: Selection
  dispatch: (a: Action) => void
}

const StoreContext = createContext<Ctx | null>(null)

function teamFromUrl(model: Model): string | null {
  if (typeof window === 'undefined') return null
  const id = new URLSearchParams(window.location.search).get('team')
  return id && model.byId.has(id) ? id : null
}

export function StoreProvider({ model, children }: { model: Model; children: ReactNode }) {
  const [sel, dispatch] = useReducer(reducer, model, (m): Selection => {
    const id = teamFromUrl(m)
    const hash = typeof window === 'undefined' ? '' : window.location.hash.slice(1)
    return { selected: id, hovered: null, leagues: new Set(), region: null, yourTeam: id, section: hash || 'pick' }
  })

  // ?team=<team_id> follows the selected team
  useEffect(() => {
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

export function useStore(): Ctx {
  const c = useContext(StoreContext)
  if (!c) throw new Error('useStore outside StoreProvider')
  return c
}
