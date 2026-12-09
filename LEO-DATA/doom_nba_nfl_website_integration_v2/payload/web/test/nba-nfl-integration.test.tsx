// Exercise the real league export contract, including missing values and joins.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import App from '../src/App'
import { parseDataset } from '../src/data'
import { makeModel } from '../src/model'

const read = (path: string) => readFileSync(resolve(__dirname, '../..', path), 'utf8')
const dataset = () => parseDataset({
  scores: read('LEO-MODELS/exports/doom_scores_nba_nfl_current.csv'),
  history: read('LEO-MODELS/exports/doom_scores_nba_nfl_history.csv'),
  comparables: read('LEO-MODELS/exports/comparables_current.csv'),
  teams: read('ADAM-DATA/exports/teams_current.csv'),
})

describe('real NBA/NFL model exports', () => {
  it('defaults to three seasons and switches explanations without hiding the measured profile', () => {
    window.history.replaceState(null, '', '/team/NBA-utah-jazz')
    const ds = dataset()
    render(<App dataset={ds} path="/team/NBA-utah-jazz" />)
    try {
      const three = screen.getByRole('button', { name: 'Three-season outlook' })
      expect(three.getAttribute('aria-pressed')).toBe('true')
      expect(screen.getByRole('heading', { name: 'Why 90?' })).toBeTruthy()
      const profile = screen.getByRole('table', { name: 'Measured team profile' })
      for (const pillar of ['Rebuild', 'Finances', 'Age', 'Continuity']) {
        const row = within(profile).getByRole('rowheader', {name:pillar}).closest('[role="row"]')!
        expect(within(row as HTMLElement).queryByText(/unmeasured/)).toBeNull()
      }
      const finance = within(profile).getByRole('cell', {name: /Finances:.*profile units/}).getAttribute('aria-label')
      fireEvent.click(screen.getByRole('button', { name: 'One-season outlook' }))
      expect(screen.getByRole('heading', { name: 'Why 92?' })).toBeTruthy()
      expect(window.location.search).toContain('horizon=1yr')
      expect(within(profile).getByRole('cell', {name: /Finances:.*profile units/}).getAttribute('aria-label')).toBe(finance)
      expect(within(profile).getByText('n/a — unmeasured')).toBeTruthy()
      fireEvent.click(three)
      expect(screen.getByRole('heading', { name: 'Why 90?' })).toBeTruthy()
      expect(screen.getByRole('heading', { name: 'Three-season uncertainty' })).toBeTruthy()
    } finally { cleanup(); window.history.replaceState(null, '', '/') }
  })
  it('makes all62 existing NBA/NFL registry teams fully scored in both horizons', () => {
    for (const horizon of ['1yr', '3yr'] as const) {
      const model = makeModel(dataset(), horizon)
      const teams = model.teams.filter((team) => ['NBA', 'NFL'].includes(team.league))
      expect(teams).toHaveLength(62)
      expect(new Set(teams.map((team) => team.id)).size).toBe(62)
      for (const team of teams) {
        expect(model.state(team)).toBe('full')
        expect(model.score(team)).toBeGreaterThanOrEqual(1)
        expect(model.score(team)).toBeLessThanOrEqual(100)
        expect(model.standing(team)).not.toBeNull()
        expect(model.winPct(team)).not.toBeNull()
        expect(team.city).not.toBeNull()
        expect(model.forecastNote(team)).toContain('updated through Dec 3, 2026')
      }
    }
  })

  it('provides genuine additive pillar drives, with unmeasured contracts left null', () => {
    for (const horizon of ['1yr', '3yr'] as const) {
      const model = makeModel(dataset(), horizon)
      for (const team of model.teams.filter((t) => t.row !== null)) {
        const drives = model.drives(team)
        expect(drives.find(([pillar]) => pillar === 'Contracts')?.[1]).toBeNull()
        expect(drives.find(([pillar]) => pillar === 'Finances')?.[1]).not.toBeNull()
        const sum = drives.reduce((total, [, value]) => total + (value ?? 0), 0)
        expect(sum).toBeCloseTo(Number(team.row?.[`model_z_${horizon}`]), 7)
      }
    }
  })

  it('supplies historical outcomes and comparable teams without inventing future outcomes', () => {
    const ds = dataset()
    const model = makeModel(ds, '1yr')
    for (const team of model.teams.filter((t) => t.row !== null)) {
      const history = model.historyOf(team)
      expect(history.filter((point) => point.actual !== null).length).toBeGreaterThanOrEqual(18)
      expect(history.find((point) => point.seasonStart === 2026)?.actual).toBeNull()
      expect(model.comparablesOf(team)).toHaveLength(3)
      expect(model.comparablesOf(team).every((c) => c.actual !== null && c.teamId !== team.id)).toBe(true)
      const range = model.range(team)
      expect(range).not.toBeNull()
      expect(range![0]).toBeLessThanOrEqual(model.score3yr(team)!)
      expect(range![1]).toBeGreaterThanOrEqual(model.score3yr(team)!)
    }
    expect(ds.comparables.every((row) => Number(row.latest_comparable_outcome_year) <= 2025)).toBe(true)
  })
})
