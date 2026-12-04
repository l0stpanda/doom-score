import { useEffect, useMemo, useState } from 'react'
import { Explore } from './components/Explore'
import { Search } from './components/Search'
import { Story } from './components/Story'
import { TeamPanel } from './components/TeamPanel'
import { HORIZON, type Horizon } from './config'
import { copy } from './copy'
import { loadDataset, type Dataset } from './data'
import { makeModel } from './model'
import { useStore } from './store'
import { StoreProvider } from './StoreProvider'
import { STORY_SECTIONS } from './story'
import { applyTheme, currentTheme, type Theme } from './theme'

const RAIL = [...STORY_SECTIONS.map((s) => s.id), 'explore']
const jump = (id: string) => document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth' })

/** Section dots: where you are in the story, and a way to jump. */
function Rail() {
  const { sel, dispatch } = useStore()
  return (
    <nav className="rail" aria-label="Sections">
      {RAIL.map((id) => (
        <a key={id} href={`#${id}`} aria-label={copy.rail[id]} title={copy.rail[id]}
          aria-current={sel.section === id ? 'step' : undefined}
          onClick={(e) => { e.preventDefault(); dispatch({ type: 'section', id }); jump(id) }} />
      ))}
    </nav>
  )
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

function Header({ home }: { home: boolean }) {
  const { model, dispatch } = useStore()
  return (
    <header className="site-header">
      <a href="/" className="wordmark">{copy.wordmark}</a>
      {home && <Rail />}
      <Search onPick={(t) => { dispatch({ type: 'select', id: t.id }); jump('explore') }} />
      <span className="outlook-label">{copy.outlook(model.horizon)}</span>
      <a href="/#explore" className="link">{copy.exploreLink}</a>
      <ThemeToggle />
    </header>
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

function Home() {
  const { sel } = useStore()
  // arriving with #section: jump there once the page has laid out
  useEffect(() => {
    if (sel.section !== 'pick') document.getElementById(sel.section)?.scrollIntoView?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <main>
      <Story />
      <Explore />
    </main>
  )
}

function Routes({ path }: { path: string }) {
  const m = path.match(/^\/team\/([^/]+)\/?$/)
  return (
    <>
      <Header home={!m} />
      {m ? <TeamPage id={decodeURIComponent(m[1])} /> : <Home />}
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
