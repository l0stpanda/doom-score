// Explore: filter bar, scatter, table, drawer. Views talk only to the store.
import { MARK } from '../config'
import { useEffect } from 'react'
import { copy } from '../copy'
import type { Team } from '../model'
import { useVisibleTeams } from '../hooks'
import { useStore } from '../store'
import { TeamMark } from './marks'
import { QuadrantScatter } from './QuadrantScatter'
import { RegionMap } from './RegionMap'
import { TeamPanel } from './TeamPanel'

export function FilterBar() {
  const { model, sel, dispatch } = useStore()
  return (
    <div className="filter-bar" role="group" aria-label="Leagues">
      {model.leagues.map((l) => (
        <button key={l} type="button" className="chip" aria-pressed={sel.leagues.has(l)}
          onClick={() => dispatch({ type: 'toggleLeague', league: l })}>
          {l}
          <span className="muted">{copy.leagueState[model.leagueState(l)]}</span>
        </button>
      ))}
      {(sel.leagues.size > 0 || sel.region) && (
        <button type="button" className="link" onClick={() => dispatch({ type: 'clearFilters' })}>{copy.clear}</button>
      )}
    </div>
  )
}

export function TeamTable({ teams }: { teams: Team[] }) {
  const { model, sel, dispatch } = useStore()
  // grouped by league; within a league by score (not a ranking across leagues); not scored last
  const leagues = [...new Set(teams.map((t) => t.league))].sort()
  return (
    <table className="team-table">
      <thead>
        <tr>
          <th>{copy.table.team}</th>
          <th className="num">{copy.table.score}</th>
          <th>{copy.table.band}</th>
          <th>{copy.table.quadrant}</th>
          <th className="num">{copy.table.standing}</th>
        </tr>
      </thead>
      {leagues.map((l) => {
        const rows = teams
          .filter((t) => t.league === l)
          .sort((a, b) => (model.score(b) ?? -1) - (model.score(a) ?? -1) || a.name.localeCompare(b.name))
        return (
          <tbody key={l}>
            <tr className="group">
              <th colSpan={5} scope="colgroup">{l}</th>
            </tr>
            {rows.map((t) => {
              const s = model.score(t)
              const x = model.standing(t)
              return (
                <tr key={t.id} aria-selected={sel.selected === t.id}
                  className={sel.hovered === t.id || (sel.hoveredRegion !== null && t.regionId === sel.hoveredRegion) ? 'hovered' : undefined}
                  onMouseEnter={() => dispatch({ type: 'hover', id: t.id })}
                  onMouseLeave={() => dispatch({ type: 'hover', id: null })}>
                  <td>
                    <button type="button" className="team-link" onClick={() => dispatch({ type: 'select', id: t.id })}>
                      <TeamMark team={t} size={MARK.list} /> {t.name}
                    </button>
                  </td>
                  <td className="num">{s ?? ''}</td>
                  <td>{s === null ? <span className="muted">{copy.notScored}</span> : model.band(s).label}</td>
                  <td>{model.quadrantName(t) ?? ''}</td>
                  <td className="num">{x === null ? '' : Math.round(x)}</td>
                </tr>
              )
            })}
          </tbody>
        )
      })}
    </table>
  )
}

export function Drawer({ teams }: { teams: Team[] }) {
  const { model, sel, dispatch } = useStore()
  const team = sel.selected ? model.byId.get(sel.selected) : undefined
  const order = [...teams].sort(model.bandOrder)
  const i = team ? order.findIndex((t) => t.id === team.id) : -1
  useEffect(() => {
    if (!team) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dispatch({ type: 'select', id: null })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [team, dispatch])
  if (!team) return null
  const go = (d: number) => {
    if (order.length === 0) return
    const j = i < 0 ? 0 : (i + d + order.length) % order.length
    dispatch({ type: 'select', id: order[j].id })
  }
  return (
    <aside className="drawer" aria-label={team.name}>
      <nav className="drawer-nav">
        <button type="button" onClick={() => go(-1)} aria-label={copy.prev}>‹</button>
        <button type="button" onClick={() => go(1)} aria-label={copy.next}>›</button>
        <a href={`/team/${encodeURIComponent(team.id)}`}>{copy.fullPage}</a>
        {sel.yourTeam === team.id ? (
          <span className="muted">{copy.isMine}</span>
        ) : (
          <button type="button" className="link" onClick={() => dispatch({ type: 'yourTeam', id: team.id })}>{copy.makeMine}</button>
        )}
        <button type="button" className="close" onClick={() => dispatch({ type: 'select', id: null })} aria-label={copy.close}>×</button>
      </nav>
      <TeamPanel team={team} compact />
    </aside>
  )
}

export function Explore() {
  const { model, sel } = useStore()
  const visible = useVisibleTeams()
  const scored = visible.filter((t) => model.score(t) !== null)
  return (
    <section id="explore" className="explore" aria-labelledby="explore-h">
      <h2 id="explore-h">{copy.exploreHeading}</h2>
      <FilterBar />
      <div className="explore-body">
        <div className="explore-views">
          <div className="explore-charts">
            <QuadrantScatter teams={scored} />
            <RegionMap teams={scored} />
          </div>
          <TeamTable teams={visible.filter((t) => sel.region === null || t.regionId === sel.region)} />
        </div>
        <Drawer teams={visible} />
      </div>
    </section>
  )
}

