// Header league chips. Views talk only to the store.
import { copy } from '../copy'
import { useStore } from '../store'

export function FilterBar() {
  const { model, sel, dispatch } = useStore()
  return (
    <div className="filter-bar" data-tour="leagues" role="group" aria-label="Leagues">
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
