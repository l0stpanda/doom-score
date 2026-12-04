// Build prompt section 7: render / and a team page for each fixture with zero console errors.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import type { Horizon } from '../src/config'
import { parseDataset } from '../src/data'

const fx = (f: string) => readFileSync(resolve(__dirname, 'fixtures', f), 'utf8')
const dataset = (scores: string) =>
  parseDataset({
    scores: fx(scores),
    history: fx('doom_scores_mlb_nhl.csv'),
    comparables: fx('comparables_current.csv'),
    teams: fx('teams_current.csv'),
  })

let errors: unknown[] = []
beforeEach(() => {
  errors = []
  vi.spyOn(console, 'error').mockImplementation((...a) => { errors.push(a) })
  vi.spyOn(console, 'warn').mockImplementation((...a) => { errors.push(a) })
  window.history.replaceState(null, '', '/')
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const FIXTURES: [string, string, Horizon][] = [
  ['1 real file', 'scores_real.csv', '1yr'],
  ['3 no 3-season columns', 'scores_no_3yr.csv', '1yr'],
  ['4 one pillar removed', 'scores_no_finances.csv', '1yr'],
]

describe.each(FIXTURES)('fixture %s', (_name, file, horizon) => {
  it('renders / with no console errors', () => {
    render(<App dataset={dataset(file)} horizon={horizon} path="/" />)
    expect(screen.getByRole('table')).toBeTruthy()
    expect(errors).toEqual([])
  })
  for (const id of ['MLB-colorado-rockies', 'WNBA-LAS', 'PWHL-VGS', 'NBA-boston-celtics']) {
    it(`renders /team/${id} with no console errors`, () => {
      render(<App dataset={dataset(file)} horizon={horizon} path={`/team/${id}`} />)
      expect(screen.getAllByRole('article').length).toBe(1)
      expect(errors).toEqual([])
    })
  }
})

describe('M1 acceptance', () => {
  it('lists NBA and NFL teams as not scored, with their league chips marked', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    expect(screen.getByRole('button', { name: /NBA\s*· not scored yet/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /NFL\s*· not scored yet/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /WNBA\s*· current season/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^MLB$/ })).toBeTruthy()
    expect(screen.getAllByText('Not scored yet').length).toBeGreaterThanOrEqual(62)
  })

  it('shows a blank pillar as n/a, never 0', () => {
    // WNBA continuity is blank on current rows
    render(<App dataset={dataset('scores_real.csv')} path="/team/WNBA-LAS" />)
    const row = screen.getAllByRole('row').find((r) => within(r).queryByRole('rowheader', { name: 'Continuity' }))
    expect(row && within(row).getByText('n/a')).toBeTruthy()
  })

  it('draws expansion teams hollow', () => {
    const { container } = render(<App dataset={dataset('scores_real.csv')} path="/" />)
    const hollow = [...container.querySelectorAll('.scatter circle.mark')].filter((c) => c.getAttribute('fill') === 'var(--ground)')
    expect(hollow.length).toBeGreaterThan(0)
  })

  it('selecting a team opens the drawer and sets ?team=', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    fireEvent.click(screen.getByRole('button', { name: /Colorado Rockies/ }))
    expect(screen.getByRole('complementary', { name: 'Colorado Rockies' })).toBeTruthy()
    expect(window.location.search).toBe('?team=MLB-colorado-rockies')
  })

  it('search finds a not-scored team by city', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Green Bay' } })
    expect(screen.getByRole('option', { name: /Green Bay Packers/ })).toBeTruthy()
  })

  it('the drive pillars sum to the score shown', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/team/MLB-colorado-rockies" />)
    expect(screen.getByText('= 96')).toBeTruthy()
  })
})
