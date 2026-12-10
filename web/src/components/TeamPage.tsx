// The team page (/team/<id>): one team, top to bottom: who and how doomed, why, last season, three seasons out, how
// past calls turned out, and teams that looked like this. "＋ Compare" adds up to two more teams (?vs=a,b): the page
// keeps the same sections and splits each into side-by-side columns (each team an <article>; CSS subgrid keeps the
// sections level across columns). Removing teams down to one, or clicking a team's name, goes back to one team.
import { useEffect, useState, type CSSProperties } from 'react'
import { LEAGUE_NOTES, MARK, NOT_ENOUGH_DATA } from '../config'
import { copy } from '../copy'
import type { Model, Team } from '../model'
import { useStore } from '../store'
import { followingSeasonLabel, MAX_COMPARE, reasons, suggestions } from '../teamFacts'
import { TeamMark } from './marks'
import { WhyBars } from './Pillars'
import { Search } from './Search'
import { TrackRecord } from './TrackRecord'
import { magnifiedContributionLimit, smallerContributionLimit, smallContributionSummary, STANDARD_CONTRIBUTION_LIMIT } from '../contributionScale'

/** The teams the URL asks for: the path's team, then ?vs= (known teams only, no repeats, at most three). */
function idsFrom(model: Model, first: string, search: string): string[] {
  const vs = new URLSearchParams(search).get('vs')?.split(',') ?? []
  return [...new Set([first, ...vs])].filter((id) => model.byId.has(id)).slice(0, MAX_COMPARE)
}

function urlOf(ids: string[]): string {
  const [first, ...vs] = ids
  return `/team/${encodeURIComponent(first)}${vs.length ? `?vs=${vs.map(encodeURIComponent).join(',')}` : ''}`
}

function Verdict({ team }: { team: Team }) {
  const { model } = useStore()
  const s = model.score(team)
  const q = model.quadrant(team)
  if (s === null) return <p className="muted">{model.horizon === '3yr' && team.row ? copy.noThreeSeason : copy.notScored}</p>
  const band = model.band(s)
  return (
    <>
      <div className="tp-verdict">
        <span className="score-num">{s}</span>
        <span className="band-word" style={{ color: `var(--band-${band.key}-ink)` }}>{band.label}</span>
      </div>
      <p className="forecast-context">{model.horizon === '1yr' ? 'One-season outlook' : 'Three-season outlook'}{model.forecastWindow(team) ? ` · ${model.forecastWindow(team)}` : ''}</p>
      <p className="score-help-link"><a href="/how-it-works#doom-score">{copy.scoreMeaning}</a></p>
      {band.key === 'average'
        ? <p className="tp-line">{copy.nearAverageOutlook}</p>
        : q && <p className="tp-line"><strong>{model.quadrantName(team)}:</strong> {copy.quadrantLine[q]}</p>}
    </>
  )
}

function TeamColumn({ team, n, onRemove, onFocus, contributionLimit, magnified, canMagnify, onToggleMagnify, smallerLimit }: {
  team: Team; n: number; onRemove: () => void; onFocus: () => void;
  contributionLimit: number; magnified: boolean; canMagnify: boolean; onToggleMagnify: () => void; smallerLimit: number
}) {
  const { model } = useStore()
  const s = model.score(team)
  const win = model.winPct(team)
  const s3 = model.score3yr(team)
  const range = model.range(team)
  const top = reasons(model, team)
  const similar = model.comparablesOf(team).slice(0, 3)
  const sameSeasonComparables = ['NBA', 'NFL'].includes(team.league)
  const followingSeasonComparables = ['MLB', 'NHL'].includes(team.league)
  const comparisonStart = (season: string) => sameSeasonComparables ? season : followingSeasonComparables ? followingSeasonLabel(season) : null
  const comparisonWindow = (season: string) => {
    const start = comparisonStart(season)
    return model.horizon === '3yr' ? model.forecastWindow({...team, season:start}, '3yr') : start?.replace('-', '–')
  }
  const thin = NOT_ENOUGH_DATA.has(team.league) // too new a league for the sections below the record
  return (
    <article className="tp-col" id={`comparison-${team.id}`} aria-label={team.name}>
      <header className="tp-head">
        <TeamMark team={team} size={n === 1 ? MARK.header + 24 : MARK.header} />
        <div>
          {n === 1 ? (
            <h1>{team.name}</h1>
          ) : (
            <h2><button type="button" className="link tp-name" onClick={onFocus} aria-label={copy.focusTeam(team.name)}>{team.name}</button></h2>
          )}
          <p className="muted">
            {team.league}
            {team.city ? ` · ${team.city}` : ''}
            {team.expansion && <span className="tag">{copy.expansion}</span>}
            {team.demo && <span className="tag demo">{copy.demo}</span>}
          </p>
        </div>
        {n > 1 && <button type="button" className="tp-remove" onClick={onRemove} aria-label={copy.removeTeam(team.name)}>×</button>}
      </header>

      <section className="tp-sec"><Verdict team={team} /></section>

      <section className="tp-sec">
        {s !== null && (
          <>
            <h2>{copy.whyHeading(s)}</h2>
            {top.length > 0 && <p className="tp-line">{smallContributionSummary(model, team) ?? copy.why(top[0].pillar, top[0].value > 0)}</p>}
            <WhyBars team={team} limit={contributionLimit} magnified={magnified} canMagnify={canMagnify} onToggle={onToggleMagnify} comparing={n > 1} smallerLimit={smallerLimit} />
          </>
        )}
      </section>

      <section className="tp-sec">
        <h2>{copy.recentSeasonHeading}</h2>
        <p className="tp-stat">{win === null ? copy.noWinRate : `${win.toFixed(3).replace(/^0/, '')} ${model.recordMetric(team)}`}</p>
        <p className="muted">{model.recordContext(team)}</p>
      </section>

      {thin ? (
        s !== null && (
          <>
            {[copy.threeHeading, copy.trackHeading, copy.similarHeading].map((h) => (
              <section key={h} className="tp-sec">
                <h2>{h}</h2>
                <p className="muted">{copy.notEnoughData(team.league)}</p>
              </section>
            ))}
          </>
        )
      ) : (
        <>
          <section className="tp-sec">
            {s3 !== null ? (
              <>
                <h2>{copy.threeHeading}</h2>
                {model.forecastWindow(team, '3yr') && <p className="forecast-context">{model.forecastWindow(team, '3yr')}</p>}
                <p className="muted">Average outlook across these three seasons.</p>
                <p className="tp-stat">{s3}</p>
                {range && (
                  <div className="range" aria-label={copy.likelyRange(range[0], range[1])}>
                    <span className="range-bar" style={{ left: `${range[0]}%`, width: `${range[1] - range[0]}%` }} />
                    <span className="range-point" style={{ left: `${s3}%` }} />
                    <span className="caption">{copy.likelyRange(range[0], range[1])}</span>
                  </div>
                )}
              </>
            ) : (
              s !== null && (
                <>
                  <h2>{copy.threeHeading}</h2>
                  <p className="muted">{copy.noThreeSeason}</p>
                </>
              )
            )}
          </section>

          <section className="tp-sec">
            {s !== null && (
              <>
                <h2>{copy.trackHeading}</h2>
                <TrackRecord team={team} />
              </>
            )}
          </section>

          <section className="tp-sec">
            {s !== null && (
              <>
                <h2>{copy.similarHeading}</h2>
                {similar.length === 0 ? (
                  <p className="muted">{copy.noSimilar}</p>
                ) : (
                  <>
                    <p className="muted">{model.horizon === '3yr' ? 'First-season win rate and observed three-season Doom Score. Outcome years are shown for each team.' : sameSeasonComparables ? copy.forecastSeasonSimilarCaption : followingSeasonComparables ? copy.followingSeasonSimilarCaption : copy.similarCaption}</p>
                    <ul className="tp-similar">
                      {similar.map((c) => (
                        <li key={c.rank} className="sim-timeline">
                          <div className="sim-team"><strong>{c.team}</strong><span className="muted sim-profile-season">Similar team in {c.season.replace('-', '–')}</span></div>
                          <div className="sim-outcome">
                            <span className="sim-outcome-season">{comparisonWindow(c.season) ?? 'Forecast'} outcome:</span>
                            <span className="sim-record" aria-label={(sameSeasonComparables ? copy.forecastSeasonRecordLabel : copy.nextRecordLabel)(c.nextWinPct)}>{c.nextWinPct === null ? 'Win rate unavailable' : copy.winRate(c.nextWinPct)}{model.horizon === '3yr' && <span> ({comparisonStart(c.season) ?? 'first season'} only)</span>}</span>
                            <span className="sim-doom" aria-label={model.horizon === '3yr' ? `Observed three-season Doom Score ${c.actual ?? 'unavailable'}` : (sameSeasonComparables ? copy.forecastSeasonDoomLabel : copy.nextDoomLabel)(c.actual)}>{model.horizon === '3yr' ? 'Observed three-season Doom Score' : 'Observed Doom Score'} <strong>{c.actual ?? 'unavailable'}</strong></span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </>
            )}
          </section>
        </>
      )}

      <section className="tp-sec">
        {LEAGUE_NOTES[team.league] && <p className="note">{LEAGUE_NOTES[team.league]}</p>}
        {team.row?.forecast_note && <p className="note">{String(team.row.forecast_note)}</p>}
      </section>
    </article>
  )
}

function ComparePicker({ team, ids, onPick, onClose }: { team: Team; ids: string[]; onPick: (t: Team) => void; onClose: () => void }) {
  const { model } = useStore()
  const sug = suggestions(model, team, ids)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="tp-picker" role="group" aria-label={copy.compareSearch}>
      <Search onPick={(t) => !ids.includes(t.id) && onPick(t)} />
      {sug.length > 0 && (
        <div className="tp-suggest">
          <span className="muted">{copy.suggested}</span>
          {sug.map((x) => (
            <button key={x.team.id} type="button" className="chip" onClick={() => onPick(x.team)}>
              <TeamMark team={x.team} size={MARK.chart} /> {x.team.name} <span className="muted">· {copy.suggestion[x.kind]}</span>
            </button>
          ))}
        </div>
      )}
      <button type="button" className="link" onClick={onClose}>{copy.doneComparing}</button>
    </div>
  )
}

export function TeamPage({ id }: { id: string }) {
  const { model } = useStore()
  const [ids, setIds] = useState(() => idsFrom(model, id, window.location.search))
  const [picking, setPicking] = useState(() => new URLSearchParams(window.location.search).has('compare'))
  const [magnify, setMagnify] = useState(false)
  // back / forward between one team and a comparison
  useEffect(() => {
    const onPop = () => {
      const m = window.location.pathname.match(/^\/team\/([^/]+)\/?$/)
      if (m) setIds(idsFrom(model, decodeURIComponent(m[1]), window.location.search))
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [model])

  const teams = ids.map((x) => model.byId.get(x)!).filter(Boolean)
  const zoomLimit = magnifiedContributionLimit(model, teams)
  const canMagnify = zoomLimit < STANDARD_CONTRIBUTION_LIMIT
  const magnified = magnify && canMagnify
  const contributionLimit = magnified ? zoomLimit : STANDARD_CONTRIBUTION_LIMIT
  const smallerLimit = smallerContributionLimit(model, teams)
  if (teams.length === 0) return <main className="team-page"><p>{copy.notScored}</p></main>

  const show = (next: string[], push: boolean) => {
    setIds(next)
    if (push) window.history.pushState(null, '', urlOf(next))
    else window.history.replaceState(null, '', urlOf(next))
  }
  const add = (t: Team) => {
    if (ids.includes(t.id) || ids.length >= MAX_COMPARE) return
    show([...ids, t.id], true)
    setPicking(false)
  }
  const canAdd = teams.length < MAX_COMPARE && model.score(teams[0]) !== null
  return (
    <main className="team-page" data-n={teams.length}>
      <div className="tp-bar">
        <a className="link" href={`/?team=${encodeURIComponent(teams[0].id)}`}>{copy.backToMap}</a>
        {canAdd && (
          <button type="button" className="chip" aria-expanded={picking} onClick={() => setPicking((p) => !p)}>{copy.compareWith}</button>
        )}
      </div>
      {picking && canAdd && <ComparePicker team={teams[0]} ids={ids} onPick={add} onClose={() => setPicking(false)} />}
      {teams.length > 1 && <nav className="comparison-jump" aria-label="Jump to a compared team">
        <span className="muted">Jump to team</span>
        <div className="comparison-jump-links">{teams.map((team) => <a key={team.id} className="chip" href={`#comparison-${team.id}`}>{team.name}</a>)}</div>
      </nav>}
      <div className="tp-cols" style={{ '--team-count': teams.length } as CSSProperties}>
        {teams.map((t) => (
          <TeamColumn key={t.id} team={t} n={teams.length}
            contributionLimit={contributionLimit} magnified={magnified} canMagnify={canMagnify} smallerLimit={smallerLimit}
            onToggleMagnify={() => setMagnify(!magnified)}
            onRemove={() => show(ids.filter((x) => x !== t.id), true)}
            onFocus={() => show([t.id], true)} />
        ))}
      </div>
    </main>
  )
}
