// The selection store: state, actions and the hook views use. Views read and write only this, never each other.
// The provider component lives in StoreProvider.tsx (kept apart so fast refresh works).
import { createContext, useContext } from 'react'
import type { HintAt } from './hints'
import type { Model } from './model'
import { isStoryId, STORY_MODE, type StoryId } from './storylines'

export type View = 'chart' | 'map'

export interface Selection {
  view: View // the stage's mode (?view=)
  selected: string | null // team in the card (?team=); browsing never changes your team
  hovered: string | null
  hoveredRegion: string | null
  leagues: Set<string> // empty = all leagues
  region: string | null // region filter and map zoom (click a region; carries over to the chart)
  story: StoryId | null // active storyline (?story=)
  beforeStory: { view: View; region: string | null } | null // the view to restore when the storyline is cleared
  hint: HintAt | null // the one first-time hint on screen
  query: string // what is typed in the header search; the stage highlights the teams it matches, letter by letter
}

export type Action =
  | { type: 'view'; view: View }
  | { type: 'select'; id: string | null }
  | { type: 'hover'; id: string | null }
  | { type: 'hoverRegion'; id: string | null }
  | { type: 'toggleLeague'; league: string }
  | { type: 'setLeagues'; leagues: string[] }
  | { type: 'clearFilters' }
  | { type: 'region'; id: string | null }
  | { type: 'story'; id: StoryId | null } // the active chip again, or null: clear and restore
  | { type: 'hint'; at: HintAt | null }
  | { type: 'query'; q: string }

export function reducer(s: Selection, a: Action): Selection {
  switch (a.type) {
    case 'view':
      if (s.view === a.view) return s
      // going to the map starts fresh: the team picked on the chart is let go, and the storyline ends (its chips are
      // Chart mode only)
      if (a.view === 'map') return { ...s, view: a.view, selected: null, hovered: null, story: null, beforeStory: null }
      return { ...s, view: a.view }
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
    case 'setLeagues':
      return { ...s, leagues: new Set(a.leagues) }
    case 'clearFilters':
      return { ...s, leagues: new Set(), region: null }
    case 'region':
      return { ...s, region: a.id }
    case 'story': {
      if (a.id === null || a.id === s.story) {
        if (!s.story) return s
        const back = s.beforeStory ?? { view: s.view, region: s.region }
        return { ...s, story: null, beforeStory: null, view: back.view, region: back.region }
      }
      const before = s.beforeStory ?? { view: s.view, region: s.region }
      return { ...s, story: a.id, beforeStory: before, view: STORY_MODE[a.id], region: null }
    }
    case 'hint':
      // never two at once: a new hint waits until the one on screen is gone
      if (a.at && s.hint) return s
      return { ...s, hint: a.at }
    case 'query':
      return s.query === a.q ? s : { ...s, query: a.q }
  }
}

/** First state from the URL: ?view=, ?team= (the card), ?story= and ?leagues= (picked on the landing page). */
export function initialSelection(model: Model): Selection {
  const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search)
  const id = q.get('team')
  const story = q.get('story')
  const view: View = q.get('view') === 'map' ? 'map' : q.get('view') === 'chart' ? 'chart' : isStoryId(story) ? STORY_MODE[story] : 'chart'
  return {
    view,
    selected: id && model.byId.has(id) ? id : null,
    hovered: null,
    hoveredRegion: null,
    leagues: new Set((q.get('leagues') ?? '').split(',').filter((l) => model.leagues.includes(l))),
    region: null,
    story: isStoryId(story) && view === 'chart' ? story : null, // the storyline chips are Chart mode only
    beforeStory: isStoryId(story) && view === 'chart' ? { view: 'chart', region: null } : null,
    hint: null,
    query: '',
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
