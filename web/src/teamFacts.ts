// Facts about one team that the team panel and the team page both show, computed from the model (nothing hard-coded):
// the reasons that move the score most, how past calls turned out, and teams to suggest for a comparison.
import type { Pillar } from './config'
import type { HistoryPoint, Model, Team } from './model'

export interface Reason {
  pillar: Pillar
  value: number // > 0 pushes doom up, < 0 pulls it down
}

/** Explicit outcome season for MLB/NHL comparables, whose outcomes follow the profile season. */
export function followingSeasonLabel(season: string): string | null {
  const match = season.match(/^(\d{4})(?:[-–](\d{2}|\d{4}))?$/)
  if (!match) return null
  const year = Number(match[1])
  if (!match[2]) return String(year + 1)
  if (Number(match[2]) !== (match[2].length === 2 ? (year + 1) % 100 : year + 1)) return null
  return `${year + 1}–${String(year + 2).slice(-2)}`
}

/** The pillars that move the score, biggest first (pillars with no value left out). */
export function reasons(model: Model, team: Team): Reason[] {
  return model
    .drives(team)
    .filter((d): d is [Pillar, number] => d[1] !== null && d[1] !== 0)
    .map(([pillar, value]) => ({ pillar, value }))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
}

/** Past seasons with both a call and an outcome, and how many landed on the right side of 50. */
export function trackRecord(history: HistoryPoint[]): { checked: HistoryPoint[]; right: number } {
  const checked = history.filter((h) => h.predicted !== null && h.actual !== null)
  const right = checked.filter((h) => (h.predicted! >= 50) === (h.actual! >= 50)).length
  return { checked, right }
}

export const MAX_COMPARE = 3

export interface Suggestion {
  kind: 'closest' | 'otherEnd'
  team: Team
}

/**
 * Up to two teams to compare with: the nearest score in the same league and the other end of that league.
 * Teams already shown are skipped. Geographic proximity is not used as a proxy for rivalry.
 */
export function suggestions(model: Model, team: Team, shown: string[]): Suggestion[] {
  const s = model.score(team)
  if (s === null) return []
  const taken = new Set(shown)
  const pool = model.teams.filter((t) => !taken.has(t.id) && model.score(t) !== null)
  const near = (ts: Team[]) => [...ts].sort((a, b) => Math.abs(model.score(a)! - s) - Math.abs(model.score(b)! - s) || a.name.localeCompare(b.name))[0]
  const out: Suggestion[] = []
  const add = (kind: Suggestion['kind'], t: Team | undefined) => {
    if (t && !out.some((o) => o.team.id === t.id)) out.push({ kind, team: t })
  }
  const league = pool.filter((t) => t.league === team.league)
  add('closest', near(league))
  add('otherEnd', [...league].sort((a, b) => (s >= 50 ? model.score(a)! - model.score(b)! : model.score(b)! - model.score(a)!) || a.name.localeCompare(b.name))[0])
  return out
}
