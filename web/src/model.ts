// Accessors: components call these and never read columns directly. Nothing here knows a league's name.
import { BANDS, PILLARS, QUADRANTS, type Band, type Horizon, type Pillar, type QuadrantKey } from './config'
import type { Cell, Dataset, Row } from './data'

export type TeamState = 'full' | 'current' | 'none'

export interface Team {
  id: string
  league: string
  name: string
  season: string | null
  source: string | null
  expansion: boolean
  demo: boolean
  monogram: string
  logo: string | null // served path; null = monogram on the same disc
  city: string | null
  regionId: string | null
  lat: number | null
  lon: number | null
  row: Row | null // the scores row; null = not scored in any outlook
}

export interface HistoryPoint {
  seasonStart: number
  season: string
  predicted: number | null
  actual: number | null
  live: boolean
}

export interface Comparable {
  rank: number
  teamId: string
  team: string
  season: string
  standing: number | null
  actual: number | null
  nextWinPct: number | null // the team's win % the season after (scripts/comp-records.mjs), null when not known
}

const asNum = (v: Cell | undefined): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const asStr = (v: Cell | undefined): string | null => (v === null || v === undefined ? null : String(v))

// history file: the 3-season score keeps Ben's column name (doom_score); FRONTEND_DATA.md section 2
const HISTORY_COLUMNS: Record<Horizon, { predicted: string; actual: string }> = {
  '1yr': { predicted: 'doom_score_1yr', actual: 'actual_score_1yr' },
  '3yr': { predicted: 'doom_score', actual: 'actual_score' },
}

export function band(score: number): Band {
  return BANDS.find((b) => score >= b.min && score <= b.max) ?? (score < BANDS[0].min ? BANDS[0] : BANDS[BANDS.length - 1])
}

function teamsFrom(ds: Dataset): Team[] {
  const reg = new Map<string, Row>()
  for (const r of ds.registry) reg.set(String(r.team_id), r)
  const out: Team[] = []
  const seen = new Set<string>()
  const make = (id: string, league: string, name: string, row: Row | null): Team => {
    const g = reg.get(id)
    return {
      id,
      league,
      name,
      season: asStr(row?.season),
      source: asStr(row?.source),
      expansion: row?.expansion === true,
      demo: row?.demo === true,
      monogram: asStr(g?.monogram) ?? id.slice(id.indexOf('-') + 1).toUpperCase(),
      logo: ds.logos[id] ?? null,
      city: asStr(g?.city),
      regionId: asStr(g?.region_id),
      lat: asNum(g?.lat),
      lon: asNum(g?.lon),
      row,
    }
  }
  for (const r of ds.scores) {
    const id = String(r.team_id)
    seen.add(id)
    out.push(make(id, String(r.league), String(r.team_name), r))
  }
  // registry teams with no scores row: listed and searchable as not scored
  for (const r of ds.registry) {
    const id = String(r.team_id)
    if (!seen.has(id)) out.push(make(id, String(r.league), String(r.team_name), null))
  }
  return out
}

export function makeModel(ds: Dataset, horizon: Horizon) {
  const teams = teamsFrom(ds)
  const byId = new Map(teams.map((t) => [t.id, t]))

  const history = new Map<string, Row[]>()
  for (const r of ds.history) {
    const id = String(r.team_id)
    if (!history.has(id)) history.set(id, [])
    history.get(id)!.push(r)
  }
  const comps = new Map<string, Row[]>()
  for (const r of ds.comparables) {
    const id = String(r.team_id)
    if (!comps.has(id)) comps.set(id, [])
    comps.get(id)!.push(r)
  }

  const score = (t: Team): number | null => asNum(t.row?.[`doom_score_${horizon}`])
  // Expansion placeholders belong at the origin, not at an imputed league standing.
  // Keep the observed win rate missing: x=0 does not mean they lost every game.
  const noPwhlRecord = (t: Team) => t.league === 'PWHL' && t.expansion &&
    asNum(t.row?.recent_win_pct) === null && asNum(t.row?.last_season_win_pct) === null
  const standing = (t: Team): number | null => noPwhlRecord(t) ? 0 : asNum(t.row?.recent_standing_pct) ?? asNum(t.row?.standing_pct)
  const pillarValues = (t: Team, prefix: string): [Pillar, number | null][] =>
    PILLARS.map((p) => [p, asNum(t.row?.[`${prefix}${p}`])])
  const drives = (t: Team) => pillarValues(t, `drive_${horizon}_`)
  const stands = (t: Team) => pillarValues(t, 'stand_')
  const range = (t: Team): [number, number] | null => {
    const lo = asNum(t.row?.score_3yr_lo80)
    const hi = asNum(t.row?.score_3yr_hi80)
    return lo !== null && hi !== null ? [lo, hi] : null
  }
  const score3yr = (t: Team): number | null => asNum(t.row?.doom_score_3yr)
  const forecastWindow = (t: Team, selected: Horizon = horizon): string | null => {
    const season = t.season?.match(/^(\d{4})(?:[-–](\d{2}))?$/)
    if (!season) return t.season
    const year = Number(season[1])
    const label = (start: number) => season[2] ? `${start}–${String(start + 1).slice(-2)}` : String(start)
    return selected === '1yr' ? label(year) : `${label(year)} through ${label(year + 2)}`
  }
  const winPct = (t: Team): number | null => t.row?.recent_record_kind != null
    ? asNum(t.row.recent_win_pct) : asNum(t.row?.last_season_win_pct)
  const recordMetric = (_t: Team) => 'win rate'
  const recordContext = (t: Team): string => {
    if (noPwhlRecord(t)) return 'No observed season record · Chart x = 0 is a placeholder'
    const kind = asStr(t.row?.recent_record_kind) ?? (t.row?.record_as_of ? 'current' : t.expansion ? 'estimated' : 'completed')
    const season = asStr(t.row?.recent_record_season)
    const date = asStr(t.row?.recent_record_as_of) ?? asStr(t.row?.record_as_of)
    const label = kind === 'current' ? 'Season so far' : kind === 'estimated' ? 'Estimated record; no observed season yet' : kind === 'unavailable' ? 'No observed record available' : 'Latest completed season'
    return [season, label, date ? `Through ${date}` : null].filter(Boolean).join(' · ')
  }

  const historyOf = (t: Team): HistoryPoint[] => {
    const cols = HISTORY_COLUMNS[horizon]
    return (history.get(t.id) ?? [])
      .map((r) => ({
        seasonStart: asNum(r.season_start_year) ?? 0,
        season: String(r.season),
        predicted: asNum(r[cols.predicted]),
        actual: asNum(r[cols.actual]),
        live: r.pred_type === 'live',
      }))
      .sort((a, b) => a.seasonStart - b.seasonStart)
  }

  const comparablesOf = (t: Team): Comparable[] =>
    (comps.get(t.id) ?? [])
      .map((r) => ({
        rank: asNum(r.comp_rank) ?? 0,
        teamId: String(r.comp_team_id),
        team: String(r.comp_team),
        season: String(r.comp_season),
        standing: asNum(r.comp_standing_pct),
        actual: asNum(r[`comp_actual_score_${horizon}`]),
        nextWinPct: asNum(r.comp_next_win_pct), // added by scripts/comp-records.mjs
      }))
      .sort((a, b) => a.rank - b.rank)

  const state = (t: Team): TeamState =>
    score(t) === null ? 'none' : (history.get(t.id)?.length ?? 0) > 0 ? 'full' : 'current'

  const quadrant = (t: Team): QuadrantKey | null => {
    const s = score(t)
    const x = standing(t)
    if (s === null || x === null || noPwhlRecord(t)) return null
    if (s >= 50) return x >= 50 ? 'cliff' : 'doomedNow'
    return x >= 50 ? 'contender' : 'rising'
  }

  const leagues = [...new Set(teams.map((t) => t.league))].sort()
  const leagueState = (league: string): TeamState => {
    const ts = teams.filter((t) => t.league === league)
    if (ts.some((t) => state(t) === 'full')) return 'full'
    if (ts.some((t) => state(t) === 'current')) return 'current'
    return 'none'
  }

  /** Team order for Prev/Next and lists: band (most doomed first), then alphabetical. Not a ranking. */
  const bandOrder = (a: Team, b: Team) => {
    const sa = score(a)
    const sb = score(b)
    const ba = sa === null ? -1 : BANDS.indexOf(band(sa))
    const bb = sb === null ? -1 : BANDS.indexOf(band(sb))
    return bb - ba || a.name.localeCompare(b.name)
  }

  /** "Winning but doomed": the scored Fool's gold team with the largest standing - (100 - score). */
  const featured = (): Team | null => {
    let best: Team | null = null
    let bestV = -Infinity
    for (const t of teams) {
      const s = score(t)
      const x = standing(t)
      if (s === null || x === null || quadrant(t) !== 'cliff') continue
      const v = x - (100 - s)
      if (v > bestV) {
        bestV = v
        best = t
      }
    }
    return best ?? teams.find((t) => score(t) !== null) ?? null
  }

  // region names from the map file (a region without a shape keeps its id)
  const regionNames = new Map<string, string>()
  const geoms = (ds.topo?.objects.regions as { geometries?: { properties?: Record<string, string> }[] } | undefined)?.geometries
  for (const g of geoms ?? []) if (g.properties?.region_id) regionNames.set(g.properties.region_id, g.properties.name ?? g.properties.region_id)

  return {
    horizon,
    teams,
    topo: ds.topo,
    regionName: (id: string) => regionNames.get(id) ?? id,
    leagues,
    byId,
    hasColumn: (c: string) => ds.scoreColumns.has(c),
    score,
    score3yr,
    forecastWindow,
    standing,
    drives,
    stands,
    range,
    winPct,
    recordMetric,
    recordContext,
    historyOf,
    comparablesOf,
    state,
    quadrant,
    quadrantName: (t: Team) => {
      const q = quadrant(t)
      return q ? QUADRANTS[q] : null
    },
    band,
    leagueState,
    bandOrder,
    featured,
  }
}

export type Model = ReturnType<typeof makeModel>
