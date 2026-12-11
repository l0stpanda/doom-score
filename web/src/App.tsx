import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Arena } from './components/Arena'
import { MapLegend } from './components/MapBase'
import { Hint } from './components/Hint'
import { FilterBar } from './components/Explore'
import { Search } from './components/Search'
import { TeamPage } from './components/TeamPage'
import { HowItWorks } from './components/HowItWorks'
import { Landing } from './components/Landing'
import { Tour } from './components/Tour'
import { tourDone } from './tour'
import { HORIZON, type Horizon } from './config'
import { copy } from './copy'
import { loadDataset, type Dataset } from './data'
import { useShowHint, useVisibleTeams } from './hooks'
import { STORY_IDS } from './storylines'
import { makeModel } from './model'
import { useStore, type View } from './store'
import { StoreProvider } from './StoreProvider'
import { applyTheme, currentTheme, type Theme } from './theme'
import { withTransition } from './transition'

const HorizonControl = createContext<{horizon: Horizon; select: (value: Horizon) => void}>({horizon:HORIZON,select:()=>{}})

function HorizonToggle() {
  const {horizon,select} = useContext(HorizonControl)
  const {model} = useStore()
  const unavailable = model.leagues.filter((league) => !model.teams.some((team) => team.league === league && model.score3yr(team) !== null))
  return <>
    <div className="view-toggle horizon-toggle" role="group" aria-label="Forecast horizon">
      {(['1yr','3yr'] as Horizon[]).map((value) => <button key={value} type="button" aria-pressed={horizon === value} onClick={() => select(value)}>{value === '1yr' ? 'One season' : 'Three seasons'}</button>)}
    </div>
    {horizon === '3yr' && unavailable.length > 0 && <p className="horizon-notice" role="status">Three-season forecasts unavailable for {unavailable.join(' and ')}. These teams remain unscored in this view.</p>}
  </>
}

function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(currentTheme)
  const next: Theme = theme === 'dark' ? 'light' : 'dark'
  return (
    <button type="button" className="theme-toggle link" aria-pressed={theme === 'light'}
      onClick={() => { applyTheme(next); setTheme(next) }}>
      {theme === 'dark' ? copy.theme.toLight : copy.theme.toDark}
    </button>
  )
}

/** Map / Chart: the strongest control in the header. */
function ViewToggle() {
  const { sel, dispatch } = useStore()
  return (
    <div className="view-toggle" data-tour="view" role="group" aria-label={copy.view.label}>
      {(['map', 'chart'] as View[]).map((v) => (
        <button key={v} type="button" aria-pressed={sel.view === v} aria-keyshortcuts={v === 'map' ? 'M' : 'C'}
          onClick={() => dispatch({ type: 'view', view: v })}>
          {copy.view[v]}
        </button>
      ))}
    </div>
  )
}

function Header({ home, expanded, onExpand, onTour }: { home: boolean; expanded: boolean; onExpand: () => void; onTour: () => void }) {
  const { sel, dispatch } = useStore()
  const ref = useRef<HTMLElement>(null)
  // the stage fills the window under the header, whatever height the header wraps to (set before the first paint)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`)
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <header className="site-header" ref={ref}>
      <a href={sel.leagues.size ? `/?leagues=${[...sel.leagues].join(',')}` : '/'} className="wordmark" onClick={(e) => {
        // back to the base chart: the scatter, no team open, no storyline or region; the picked leagues stay
        setEntered(true)
        if (!home) return
        e.preventDefault()
        withTransition(() => {
          if (sel.story) dispatch({ type: 'story', id: null }) // first: ending a storyline restores the view it began in
          dispatch({ type: 'view', view: 'chart' })
          dispatch({ type: 'select', id: null })
          dispatch({ type: 'region', id: null })
        })
        window.scrollTo?.(0, 0)
      }}>{copy.wordmark}</a>
      <Search highlight={home} onPick={(t) => {
        if (home) {
          withTransition(() => dispatch({ type: 'select', id: t.id }))
        } else window.location.href = `/?team=${encodeURIComponent(t.id)}`
      }} />
      {home && <ViewToggle />}
      {home && sel.view === 'chart' && <button type="button" className="chip expand-chart"
        aria-pressed={expanded} onClick={onExpand}>{expanded ? 'Exit expanded chart' : 'Expand chart'}</button>}
      {home && <FilterBar />}
      <HorizonToggle />
      {home && sel.view === 'map' && <div className="map-region-picker"><RegionSelect map /><RegionTeamSelect /><MapLegend mobile /></div>}
      <ThemeToggle />
      {home && <button type="button" className="tour-replay link" onClick={onTour}>{copy.tour.replay}</button>}
      <a href="/how-it-works" className="help-link">{copy.help}</a>
    </header>
  )
}

/** Chart mode's region filter: the map's regions (those with teams), A–Z. The same filter as clicking a region on the map. */
function RegionSelect({ map = false }: { map?: boolean }) {
  const { model, sel, dispatch } = useStore()
  const regions = useMemo(
    () => [...new Set(model.teams.flatMap((t) => (t.regionId ? [t.regionId] : [])))]
      .map((id) => ({ id, name: model.regionName(id) }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    [model],
  )
  if (regions.length === 0) return null
  return (
    <label className={`region-select${sel.region ? ' active' : ''}`}>
      <span className="muted">{map ? 'Choose a region' : copy.regionFilter}</span>
      <select value={sel.region ?? ''} onChange={(e) => {
        if (map && sel.selected) dispatch({ type: 'select', id: null })
        if (map && sel.hoveredRegion) dispatch({ type: 'hoverRegion', id: null })
        dispatch({ type: 'region', id: e.target.value || null })
      }}>
        <option value="">{copy.map.allRegions}</option>
        {regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
      </select>
    </label>
  )
}

/** Under the header in Chart mode: the storyline chips and the region filter. */
function StorylineRow() {
  const { sel, dispatch } = useStore()
  const showHint = useShowHint()
  if (sel.view === 'map') return null
  return (
    <div className="storylines" data-tour="stories" role="group" aria-label={copy.storylinesLabel}>
      {STORY_IDS.map((id) => (
        <button key={id} type="button" className={`chip${sel.story === id ? ' active' : ''}`}
          data-story={id} aria-pressed={sel.story === id}
          onClick={(e) => {
            const on = sel.story !== id
            dispatch({ type: 'story', id })
            if (on) showHint('story', e.currentTarget)
          }}>
          {copy.stories[id].chip}
        </button>
      ))}
      {sel.story && (
        <button type="button" className="link clear-story" onClick={() => dispatch({ type: 'story', id: null })}>{copy.clearStory}</button>
      )}
      <RegionSelect />
    </div>
  )
}

function RegionTeamSelect() {
  const { sel, dispatch } = useStore()
  const visible = useVisibleTeams()
  if (!sel.region) return null
  const teams = visible.filter((team) => team.regionId === sel.region).sort((a, b) => a.name.localeCompare(b.name))
  if (!teams.length) return null
  return (
    <label className="region-select">
      <span className="muted">Choose a team</span>
      <select value={teams.some((team) => team.id === sel.selected) ? sel.selected! : ''}
        onChange={(event) => dispatch({ type: 'select', id: event.target.value || null })}>
        <option value="">Teams in this region ({teams.length})</option>
        {teams.map((team) => <option key={team.id} value={team.id}>{team.name} · {team.league}</option>)}
      </select>
    </label>
  )
}

function Home({ expanded }: { expanded: boolean }) {
  const { sel } = useStore()

  return (
    <>
      <StorylineRow />
      <main className="home" data-view={sel.view}>
        <Arena expandedChart={expanded} />
      </main>
      <Hint />
    </>
  )
}

const mobileChartQuery = '(max-width: 950px)'

/** The tour runs every time you come in from the landing page, and on a first visit straight to the dashboard. */
function Routes({ path, tourOnStart, fromLanding }: { path: string; tourOnStart: boolean; fromLanding: boolean }) {
  const team = path.match(/^\/team\/([^/]+)\/?$/)
  const help = /^\/(help|how-it-works)\/?$/.test(path)
  const home = !team && !help
  const { sel, dispatch } = useStore()
  const [mobile, setMobile] = useState(() => window.matchMedia?.(mobileChartQuery)?.matches ?? false)
  const [expanded, setExpanded] = useState(true)
  const [touring, setTouring] = useState(() => home && tourOnStart && (fromLanding || !tourDone()))
  const chartExpanded = home && mobile && sel.view === 'chart' && expanded

  useEffect(() => {
    const query = window.matchMedia?.(mobileChartQuery)
    const update = (event: MediaQueryListEvent) => setMobile(event.matches)
    query?.addEventListener?.('change', update)
    return () => query?.removeEventListener?.('change', update)
  }, [])

  const toggle = () => {
    if (!chartExpanded && sel.selected) dispatch({ type: 'select', id: null })
    setExpanded(!chartExpanded)
  }
  return (
    <div className={chartExpanded ? 'expanded-chart' : undefined}>
      <Header home={home} expanded={chartExpanded} onExpand={toggle} onTour={() => {
        if (sel.view !== 'chart') dispatch({ type: 'view', view: 'chart' })
        if (sel.selected) dispatch({ type: 'select', id: null })
        setTouring(true)
      }} />
      {team ? <TeamPage id={decodeURIComponent(team[1])} /> : help ? <HowItWorks /> : <Home expanded={chartExpanded} />}
      {home && touring && <Tour onClose={() => setTouring(false)} />}
    </div>
  )
}

const ENTERED_KEY = 'doom-entered' // this browser tab has been past the landing page

function entered(): boolean {
  try { return sessionStorage.getItem(ENTERED_KEY) === '1' } catch { return false }
}
function setEntered(on: boolean) {
  try { if (on) sessionStorage.setItem(ENTERED_KEY, '1'); else sessionStorage.removeItem(ENTERED_KEY) } catch { /* private mode */ }
}
/** The landing page: the bare home URL on a tab's first visit (any ?team=, ?view=, ?leagues= link goes straight in). */
const atFront = () => window.location.pathname === '/' && !window.location.search && !entered()

/** dataset/horizon/path props let tests render any fixture; the live site loads /data/*. `landing` turns on the
 * landing page and first-visit tour (on for the live site, off in tests unless asked for). */
export default function App({ dataset, horizon, path, landing = !dataset }: { dataset?: Dataset; horizon?: Horizon; path?: string; landing?: boolean }) {
  const [front, setFront] = useState(() => landing && (path ?? window.location.pathname) === '/' && atFront())
  const [fromLanding, setFromLanding] = useState(false)
  const [visit, setVisit] = useState(0) // remounts the store when coming in from the landing page, so it reads the new URL
  useEffect(() => {
    if (!landing) return
    const pop = () => {
      if (window.location.pathname === '/' && !window.location.search) setEntered(false)
      setFront(atFront())
      setFromLanding(false)
      setVisit((v) => v + 1)
    }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [landing])
  const start = (leagues: string[]) => {
    setEntered(true)
    window.history.pushState(null, '', leagues.length ? `/?leagues=${leagues.map(encodeURIComponent).join(',')}` : '/')
    setFromLanding(true)
    setVisit((v) => v + 1)
    setFront(false)
    window.scrollTo?.(0, 0)
  }
  const [selectedHorizon,setSelectedHorizon] = useState<Horizon>(() => {
    if (horizon) return horizon
    if (dataset) return HORIZON
    try { return localStorage.getItem('doom-horizon') === '3yr' ? '3yr' : HORIZON } catch { return HORIZON }
  })
  const selectHorizon = (value: Horizon) => {
    setSelectedHorizon(value)
    if (!dataset) { try { localStorage.setItem('doom-horizon',value) } catch { /* Session still works without storage. */ } }
  }
  const [loaded, setLoaded] = useState<Dataset | null>(dataset ?? null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (dataset) return
    loadDataset().then(setLoaded).catch((e: Error) => setError(e.message))
  }, [dataset])
  const model = useMemo(() => (loaded ? makeModel(loaded, selectedHorizon) : null), [loaded, selectedHorizon])
  if (error) return <p role="alert">{error}</p>
  if (!model) return <p className="loading">{copy.loading}</p>
  if (front) return <Landing model={model} onStart={start} />
  return (
    <HorizonControl.Provider value={{horizon:selectedHorizon,select:selectHorizon}}>
    <StoreProvider model={model} key={visit}>
      <Routes path={path ?? window.location.pathname} tourOnStart={landing} fromLanding={fromLanding} />
    </StoreProvider>
    </HorizonControl.Provider>
  )
}
