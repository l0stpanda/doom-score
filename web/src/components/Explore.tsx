// Header league chips and the "All teams" table (the accessible view of the stage). Views talk only to the store.
import { MARK } from '../config'
import { copy } from '../copy'
import type { Team } from '../model'
import { useStore } from '../store'
import { withTransition } from '../transition'
import { TeamMark } from './marks'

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
                    <button type="button" className="team-link"
                      onClick={() => withTransition(() => dispatch({ type: 'select', id: t.id }))}>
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
