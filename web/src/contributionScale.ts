import type { Model, Team } from './model'
import type { Pillar } from './config'
import { reasons } from './teamFacts'

export const STANDARD_CONTRIBUTION_LIMIT = 2

/** A separate detail scale, excluding each team's single largest nonzero effect. */
export function smallerContributionLimit(model: Model, teams: Team[]): number {
  const maximum = Math.max(0, ...teams.flatMap((team) => reasons(model, team).slice(1).map(({ value }) => Math.abs(value))))
  if (maximum === 0) return STANDARD_CONTRIBUTION_LIMIT
  const magnitude = 10 ** Math.floor(Math.log10(maximum))
  const nice = [1, 2, 5, 10].find((multiple) => multiple * magnitude >= maximum) ?? 10
  return nice * magnitude
}

/** One symmetric scale for all teams currently being compared; never change individual values. */
export function magnifiedContributionLimit(model: Model, teams: Team[]): number {
  const maximum = Math.max(0, ...teams.flatMap((team) => model.drives(team).map(([, value]) => Math.abs(value ?? 0))))
  if (maximum === 0 || maximum >= STANDARD_CONTRIBUTION_LIMIT) return STANDARD_CONTRIBUTION_LIMIT
  const magnitude = 10 ** Math.floor(Math.log10(maximum))
  const nice = [1, 2, 5, 10].find((multiple) => multiple * magnitude >= maximum) ?? 10
  return Math.min(STANDARD_CONTRIBUTION_LIMIT, nice * magnitude)
}

export function contributionLabel(value: number): string {
  if (value === 0) return '0.0000'
  if (Math.abs(value) < 0.00005) return `${value > 0 ? '+' : '−'}<0.0001`
  return `${value > 0 ? '+' : '−'}${Math.abs(value).toFixed(4)}`
}

export function smallContributionSummary(model: Model, team: Team): string | null {
  const score = model.score(team)
  const measured = model.drives(team).filter((item): item is [Pillar, number] => item[1] !== null && item[1] !== 0)
    .sort((a,b) => Math.abs(b[1]) - Math.abs(a[1]))
  if (score === null || score < 45 || score > 55 || !measured.length || Math.abs(measured[0][1]) >= 0.05) return null
  const top = measured.slice(0, 2)
  const names = top.map(([name]) => name).join(' and ')
  const direction = top.every(([,v]) => v > 0) ? 'upward' : top.every(([,v]) => v < 0) ? 'downward' : 'opposing'
  return `The outlook is near league average. ${names} ${top.length === 1 ? 'adds a small' : 'add small'} ${direction} ${top.length === 1 ? 'contribution' : 'contributions'}.`
}
