// The selection store: state, actions and the hook views use. Views read and write only this, never each other.
// The provider component lives in StoreProvider.tsx (kept apart so fast refresh works).
import { createContext, useContext } from 'react'
import type { Model } from './model'

export interface Selection {
  selected: string | null // team_id in the drawer (browsing; never changes the story's team)
  hovered: string | null
  hoveredRegion: string | null
  leagues: Set<string> // empty = all leagues
  region: string | null // region filter (click on the map)
  yourTeam: string | null // the story's team
  section: string // story section in view (drives the progress rail and the URL hash)
}

export type Action =
  | { type: 'select'; id: string | null }
  | { type: 'hover'; id: string | null }
  | { type: 'hoverRegion'; id: string | null }
  | { type: 'toggleLeague'; league: string }
  | { type: 'clearFilters' }
  | { type: 'region'; id: string | null }
  | { type: 'yourTeam'; id: string | null }
  | { type: 'section'; id: string }

export function reducer(s: Selection, a: Action): Selection {
  switch (a.type) {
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
    case 'section':
      return s.section === a.id ? s : { ...s, section: a.id }
  }
}

/** Phones below this width open a shared ?team= link as the story team instead of the full-screen drawer. */
export const PHONE_MAX = 600

/** First state from the URL: ?team= and #section. */
export function initialSelection(model: Model): Selection {
  const w = typeof window === 'undefined' ? null : window
  const raw = w ? new URLSearchParams(w.location.search).get('team') : null
  const id = raw && model.byId.has(raw) ? raw : null
  const hash = w ? w.location.hash.slice(1) : ''
  const base = { hovered: null, hoveredRegion: null, leagues: new Set<string>(), region: null }
  if (id && w && w.innerWidth < PHONE_MAX) return { ...base, selected: null, yourTeam: id, section: 'score' }
  return { ...base, selected: id, yourTeam: id, section: hash || 'pick' }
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
