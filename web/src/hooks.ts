import type { Team } from './model'
import { useStore } from './store'

/** Teams in the selected leagues (all leagues when none is selected). */
export function useVisibleTeams(): Team[] {
  const { model, sel } = useStore()
  return model.teams.filter((t) => sel.leagues.size === 0 || sel.leagues.has(t.league))
}
