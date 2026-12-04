// The selection store: state, actions and the hook views use. Views read and write only this, never each other.
// The provider component lives in StoreProvider.tsx (kept apart so fast refresh works).
import { createContext, useContext } from 'react'
import type { Model } from './model'

export type View = 'chart' | 'map'

export interface Selection {
  view: View // the stage's mode (?view=)
  selected: string | null // team in the card (?team=); browsing never changes your team
  hovered: string | null
  hoveredRegion: string | null
  leagues: Set<string> // empty = all leagues
  region: string | null // region filter (click on the map; carries over to the chart)
  yourTeam: string | null // set by search or "Make this my team"; kept in localStorage
}

export type Action =
  | { type: 'view'; view: View }
  | { type: 'select'; id: string | null }
  | { type: 'hover'; id: string | null }
  | { type: 'hoverRegion'; id: string | null }
  | { type: 'toggleLeague'; league: string }
  | { type: 'clearFilters' }
  | { type: 'region'; id: string | null }
  | { type: 'yourTeam'; id: string | null }

export function reducer(s: Selection, a: Action): Selection {
  switch (a.type) {
    case 'view':
      return s.view === a.view ? s : { ...s, view: a.view }
    case 'select':
      return { ...s, selected: a.id }
    case 'hover':
      return s.hovered === a.id ? s : { ...s, hovered: a.id }
    case 'hoverRegion':
      return s.hoveredRegion === a.id ? s : { ...s, hoveredRegion: a.id }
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
  }
}

export const YOUR_TEAM_KEY = 'doom-your-team'

function stored(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

/** First state: ?view= and ?team= from the URL, your team from localStorage. */
export function initialSelection(model: Model): Selection {
  const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search)
  const id = q.get('team')
  const mine = stored(YOUR_TEAM_KEY)
  return {
    view: q.get('view') === 'map' ? 'map' : 'chart',
    selected: id && model.byId.has(id) ? id : null,
    hovered: null,
    hoveredRegion: null,
    leagues: new Set(),
    region: null,
    yourTeam: mine && model.byId.has(mine) ? mine : null,
  }
}

export interface Ctx {
  model: Model
  sel: Selection
  dispatch: (a: Action) => void
}

export const StoreContext = createContext<Ctx | null>(null)

export function useStore(): Ctx {
  const c = useContext(StoreContext)
  if (!c) throw new Error('useStore outside StoreProvider')
  return c
}
