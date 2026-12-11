// The front door: one screen, a two-line brief, and six league tiles. Pick one or two, then into the dashboard.
import { useState } from 'react'
import { copy } from '../copy'
import type { Model } from '../model'

export const MAX_LEAGUES = 2

const SPORT: Record<string, string> = {
  MLB: 'Baseball',
  NBA: 'Basketball',
  NFL: 'Football',
  NHL: 'Hockey',
  PWHL: 'Women’s hockey',
  WNBA: 'Women’s basketball',
}

export function Landing({ model, onStart }: { model: Model; onStart: (leagues: string[]) => void }) {
  const [picked, setPicked] = useState<string[]>([])
  const full = picked.length >= MAX_LEAGUES
  const toggle = (league: string) =>
    setPicked((p) => (p.includes(league) ? p.filter((l) => l !== league) : p.length >= MAX_LEAGUES ? p : [...p, league]))

  return (
    <main className="landing">
      <p className="landing-wordmark">{copy.wordmark}</p>
      <h1 aria-label={copy.landing.title}>{copy.landing.titleLead} <span className="doom-word">{copy.landing.titleDoom}</span></h1>
      <p className="landing-lede">{copy.landing.lede}</p>
      <div className="landing-scale" aria-hidden="true">
        <span>{copy.map.bright}</span>
        <span className="landing-scale-bar" />
        <span>{copy.map.doomed}</span>
      </div>

      <h2 className="landing-ask" id="landing-ask">{copy.landing.ask}</h2>
      <div className="league-tiles" role="group" aria-labelledby="landing-ask">
        {model.leagues.map((league) => {
          const on = picked.includes(league)
          const count = model.teams.filter((t) => t.league === league).length
          const unscored = model.leagueState(league) === 'none' ? ' · not scored yet' : ''
          return (
            <button key={league} type="button" className="league-tile" data-league={league} aria-pressed={on}
              aria-disabled={!on && full}
              aria-label={`${league}, ${SPORT[league] ?? ''}, ${count} teams${unscored}`} onClick={() => toggle(league)}>
              <span className="league-tile-name">{league}</span>
              <span className="league-tile-sport">{SPORT[league] ?? ''}</span>
              <span className="league-tile-count muted">{count} teams{unscored}</span>
            </button>
          )
        })}
      </div>
      <p className="landing-status muted" role="status">
        {picked.length === 0 ? copy.landing.none : full ? copy.landing.full : copy.landing.one}
      </p>

      <div className="landing-actions">
        <button type="button" className="landing-go" disabled={picked.length === 0} onClick={() => onStart(picked)}>
          {copy.landing.go}
        </button>
        <button type="button" className="link" onClick={() => onStart([])}>{copy.landing.all}</button>
      </div>
      <a className="landing-help link" href="/how-it-works">{copy.landing.how}</a>
    </main>
  )
}
