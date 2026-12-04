import { useEffect, useMemo, useState } from 'react'
import { Explore } from './components/Explore'
import { Search } from './components/Search'
import { TeamPanel } from './components/TeamPanel'
import { HORIZON, type Horizon } from './config'
import { copy } from './copy'
import { loadDataset, type Dataset } from './data'
import { makeModel } from './model'
import { StoreProvider, useStore } from './store'

function Header() {
  const { model } = useStore()
  return (
    <header className="site-header">
      <a href="/" className="wordmark">{copy.wordmark}</a>
      <Search onPick={() => document.getElementById('explore')?.scrollIntoView?.({ behavior: 'smooth' })} />
      <span className="outlook-label">{copy.outlook(model.horizon)}</span>
      <a href="/#explore" className="link">{copy.exploreLink}</a>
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
  return (
    <main>
      <Explore />
    </main>
  )
}

function Routes({ path }: { path: string }) {
  const m = path.match(/^\/team\/([^/]+)\/?$/)
  return (
    <>
      <Header />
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
