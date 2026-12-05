import { useEffect, useMemo, useRef, useState } from 'react'
import { Arena } from './components/Arena'
import { Hint } from './components/Hint'
import { FilterBar, TeamTable } from './components/Explore'
import { Search } from './components/Search'
import { TeamPanel } from './components/TeamPanel'
import { HORIZON, type Horizon } from './config'
import { copy } from './copy'
import { loadDataset, type Dataset } from './data'
import { useShowHint, useVisibleTeams } from './hooks'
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
  const { model, dispatch } = useStore()
  const ref = useRef<HTMLElement>(null)
  // the stage fills the window under the header, whatever height the header wraps to
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <header className="site-header" ref={ref}>
      <a href="/" className="wordmark">{copy.wordmark}</a>
      <Search onPick={(t) => {
        dispatch({ type: 'yourTeam', id: t.id })
        if (home) withTransition(() => dispatch({ type: 'select', id: t.id }))
        else window.location.href = `/?team=${encodeURIComponent(t.id)}`
      }} />
      {home && <ViewToggle />}
      {home && <FilterBar />}
      <span className="outlook-label">{copy.outlook(model.horizon)}</span>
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

function AllTeams() {
  const { sel } = useStore()
  const visible = useVisibleTeams()
  return (
    <section className="all-teams" aria-labelledby="all-h">
      <h2 id="all-h">{copy.allTeams}</h2>
      <TeamTable teams={visible.filter((t) => sel.region === null || t.regionId === sel.region)} />
    </section>
  )
}

function Home() {
  return (
    <>
      <StorylineRow />
      <main className="home">
        <Arena />
        <AllTeams />
      </main>
      <Hint />
    </>
  )
}

function TeamPage({ id }: { id: string }) {
  const { model } = useStore()
  const team = model.byId.get(id)
  return (
    <main className="team-page">
      {team ? <TeamPanel team={team} /> : <p>{copy.notScored}</p>}
    </main>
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
  const [loaded, setLoaded] = useState<Dataset | null>(dataset ?? null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (dataset) return
    loadDataset().then(setLoaded).catch((e: Error) => setError(e.message))
  }, [dataset])
  const model = useMemo(() => (loaded ? makeModel(loaded, horizon) : null), [loaded, horizon])
  if (error) return <p role="alert">{error}</p>
  if (!model) return <p className="loading">{copy.loading}</p>
  return (
    <StoreProvider model={model}>
      <Routes path={path ?? window.location.pathname} />
    </StoreProvider>
  )
}
