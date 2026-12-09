import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Arena } from './components/Arena'
import { Hint } from './components/Hint'
import { FilterBar } from './components/Explore'
import { Search } from './components/Search'
import { TeamPage } from './components/TeamPage'
import { HORIZON, type Horizon } from './config'
import { copy } from './copy'
import { loadDataset, type Dataset } from './data'
import { useShowHint } from './hooks'
import { resetHints } from './hints'
import { STORY_IDS } from './storylines'
import { makeModel } from './model'
import { useStore, type View } from './store'
import { StoreProvider } from './StoreProvider'
import { applyTheme, currentTheme, type Theme } from './theme'
import { withTransition } from './transition'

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
    <div className="view-toggle" role="group" aria-label={copy.view.label}>
      {(['map', 'chart'] as View[]).map((v) => (
        <button key={v} type="button" aria-pressed={sel.view === v} aria-keyshortcuts={v === 'map' ? 'M' : 'C'}
          onClick={() => dispatch({ type: 'view', view: v })}>
          {copy.view[v]}
        </button>
      ))}
    </div>
  )
}

function Header({ home }: { home: boolean }) {
  const { model, dispatch, setHorizon } = useStore()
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
      <a href="/" className="wordmark">{copy.wordmark}</a>
      <Search onPick={(t) => {
        if (home) withTransition(() => dispatch({ type: 'select', id: t.id }))
        else window.location.href = `/?team=${encodeURIComponent(t.id)}`
      }} />
      {home && <ViewToggle />}
      {home && <FilterBar />}
      <div className="horizon-toggle" role="group" aria-label="Forecast window">
        {(['3yr', '1yr'] as Horizon[]).map((h) => (
          <button key={h} type="button" className="chip" aria-pressed={model.horizon === h}
            onClick={() => setHorizon?.(h)}>{h === '3yr' ? 'Three-season outlook' : 'One-season outlook'}</button>
        ))}
      </div>
      <ThemeToggle />
      <a href="/help" className="link">{copy.help}</a>
    </header>
  )
}

/** Under the header: the storyline chips, and the region chip while a region is picked. */
function StorylineRow() {
  const { model, sel, dispatch } = useStore()
  const showHint = useShowHint()
  return (
    <div className="storylines" role="group" aria-label={copy.storylinesLabel}>
      {STORY_IDS.map((id) => (
        <button key={id} type="button" className={`chip${sel.story === id ? ' active' : ''}`} aria-pressed={sel.story === id}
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
      {sel.region && (
        <button type="button" className="chip active region-chip" onClick={() => dispatch({ type: 'region', id: null })}
          aria-label={copy.regionChipClear(model.regionName(sel.region))}>
          {copy.regionChip(model.regionName(sel.region))} <span aria-hidden="true">✕</span>
        </button>
      )}
    </div>
  )
}

function Home() {
  return (
    <>
      <StorylineRow />
      <main className="home">
        <Arena />
      </main>
      <Hint />
    </>
  )
}

function HelpPage() {
  const [reset, setReset] = useState(false)
  return (
    <main className="help-page">
      <h1>{copy.help}</h1>
      <p className="lede">{copy.helpSoon}</p>
      <p>
        <button type="button" className="chip" onClick={() => { resetHints(); setReset(true) }}>{copy.resetHints}</button>
        {reset && <span className="muted" role="status"> {copy.hintsReset}</span>}
      </p>
      <p><a className="link" href="/">{copy.backHome}</a></p>
    </main>
  )
}

function Routes({ path }: { path: string }) {
  const team = path.match(/^\/team\/([^/]+)\/?$/)
  const help = /^\/(help|how-it-works)\/?$/.test(path)
  return (
    <>
      <Header home={!team && !help} />
      {team ? <TeamPage id={decodeURIComponent(team[1])} /> : help ? <HelpPage /> : <Home />}
    </>
  )
}

/** dataset/horizon/path props let tests render any fixture; the live site loads /data/*. */
export default function App({ dataset, horizon = HORIZON, path }: { dataset?: Dataset; horizon?: Horizon; path?: string }) {
  const [activeHorizon, setActiveHorizon] = useState<Horizon>(() => {
    const requested = new URLSearchParams(window.location.search).get('horizon')
    return requested === '1yr' || requested === '3yr' ? requested : horizon
  })
  const setHorizon = (next: Horizon) => {
    setActiveHorizon(next)
    const url = new URL(window.location.href)
    url.searchParams.set('horizon', next)
    window.history.replaceState(null, '', url)
  }
  const [loaded, setLoaded] = useState<Dataset | null>(dataset ?? null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (dataset) return
    loadDataset().then(setLoaded).catch((e: Error) => setError(e.message))
  }, [dataset])
  const model = useMemo(() => (loaded ? makeModel(loaded, activeHorizon) : null), [loaded, activeHorizon])
  if (error) return <p role="alert">{error}</p>
  if (!model) return <p className="loading">{copy.loading}</p>
  return (
    <StoreProvider model={model} setHorizon={setHorizon}>
      <Routes path={path ?? window.location.pathname} />
    </StoreProvider>
  )
}
