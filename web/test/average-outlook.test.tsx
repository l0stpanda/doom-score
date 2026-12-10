import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { BANDS } from '../src/config'
import { copy } from '../src/copy'
import { parseDataset } from '../src/data'
import { makeModel } from '../src/model'

const dataset = parseDataset({scores:
  'league,team_id,team_name,season,doom_score_1yr,standing_pct,last_season_win_pct\n' +
  'NBA,A,Cleveland Cavaliers,2026-27,50,40,0.455\n' +
  'NFL,B,Cleveland Browns,2026,51,60,0.545\n' +
  'NBA,C,Lower Boundary,2026-27,45,70,0.6\n' +
  'NBA,D,Upper Boundary,2026-27,55,30,0.4\n' +
  'NFL,E,Buffalo Bills,2026,6,95,0.909\n'})

afterEach(() => {cleanup(); vi.restoreAllMocks(); window.history.replaceState(null,'','/'); localStorage.clear()})

describe('proportionate descriptions near the score midpoint', () => {
  it('assigns every integer score to exactly one band with neutral boundaries 45 through 55', () => {
    const model = makeModel(dataset,'1yr')
    for (let score = 1; score <= 100; score++) {
      expect(BANDS.filter((b) => score >= b.min && score <= b.max)).toHaveLength(1)
      expect(model.band(score).key === 'average').toBe(score >= 45 && score <= 55)
    }
    expect(model.band(44).label).toBe('Safer than average')
    expect(model.band(56).label).toBe('More doomed than average')
    expect(model.band(50).color).toBe('var(--band-average)')
  })

  it.each(['A','B','C','D'])('uses a neutral verdict for team %s regardless of its record quadrant', (id) => {
    render(<App dataset={dataset} path={`/team/${id}`} />)
    expect(screen.getByText('Near league average')).toBeTruthy()
    expect(screen.getByText(copy.nearAverageOutlook)).toBeTruthy()
    expect(screen.queryByText(/Truly doomed:|Fool’s gold:|Dynasty:|Hope:/)).toBeNull()
    expect(screen.queryByText('More doomed than average')).toBeNull()
  })

  it('uses the same neutral description in the overview team panel', () => {
    vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(null)
    render(<App dataset={dataset} path="/" />)
    fireEvent.click(screen.getByRole('button',{name:'Cleveland Cavaliers, NBA, doom 50, near league average'}))
    expect(screen.getByText(copy.nearAverageOutlook)).toBeTruthy()
    expect(document.querySelector('.dock-body .quadrant')?.textContent).toBe(copy.nearAverageOutlook)
  })

  it('preserves scores and the existing verdict for teams away from the midpoint', () => {
    const before = JSON.stringify(dataset.scores)
    render(<App dataset={dataset} path="/team/E" />)
    expect(screen.getByText('Safe')).toBeTruthy()
    expect(screen.getByText('Dynasty:')).toBeTruthy()
    expect(screen.getByRole('heading',{name:'Why 6?'})).toBeTruthy()
    expect(JSON.stringify(dataset.scores)).toBe(before)
  })
})
