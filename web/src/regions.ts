// Region statistics for the map and its headline. Computed from the data; nothing here names a region or league.
import { REGION_GAP_THRESHOLD } from './config'
import type { Model, Team } from './model'

export interface RegionStat {
  id: string
  name: string
  teams: Team[] // scored teams in this region
  mean: number | null // null when no scored team
}

/** Mean score of the scored teams in each region (teams without a region are skipped). */
export function regionStats(model: Model, teams: Team[]): Map<string, RegionStat> {
  const out = new Map<string, RegionStat>()
  for (const t of teams) {
    const s = model.score(t)
    if (!t.regionId || s === null) continue
    const r = out.get(t.regionId) ?? { id: t.regionId, name: model.regionName(t.regionId), teams: [], mean: null }
    r.teams.push(t)
    out.set(t.regionId, r)
  }
  for (const r of out.values()) r.mean = r.teams.reduce((a, t) => a + model.score(t)!, 0) / r.teams.length
  return out
}

/** Regions with fewer scored teams than this are hatched ("Too few teams"). */
export const MIN_TEAMS_FILL = 2
/** Both the hottest and the coolest region need at least this many scored teams for the headline to call doom regional. */
export const MIN_TEAMS_HEADLINE = 3

/** The most doomed region when the gap is real (build prompt: gap >= threshold, both ends >= 3 teams), else null. */
export function mostDoomedRegion(stats: Map<string, RegionStat>): RegionStat | null {
  const ok = [...stats.values()].filter((r) => r.teams.length >= MIN_TEAMS_HEADLINE).sort((a, b) => b.mean! - a.mean!)
  if (ok.length < 2) return null
  return ok[0].mean! - ok[ok.length - 1].mean! >= REGION_GAP_THRESHOLD ? ok[0] : null
}

/** Scored leagues (in `teams`) with no team placed in a region: listed under the map as "not on the map yet". */
export function leaguesOffMap(model: Model, teams: Team[]): string[] {
  const scored = new Set(teams.filter((t) => model.score(t) !== null).map((t) => t.league))
  const placed = new Set(teams.filter((t) => t.regionId && model.score(t) !== null).map((t) => t.league))
  return [...scored].filter((l) => !placed.has(l)).sort()
}
