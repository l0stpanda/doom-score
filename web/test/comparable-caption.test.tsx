import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../src/App'
import { parseDataset } from '../src/data'
import { followingSeasonLabel } from '../src/teamFacts'

afterEach(cleanup)
describe('comparable outcome season wording', () => {
  it.each(['NBA','NFL','MLB','NHL'])('uses the correct timing caption and accessible labels for %s', (league) => {
    const dataset = parseDataset({
      scores: `league,team_id,team_name,season,doom_score_1yr\n${league},A,Example Team,2026,6\n`,
      comparables: 'team_id,comp_rank,comp_team_id,comp_team,comp_season,comp_actual_score_1yr,comp_next_win_pct\nA,1,B,Miami Dolphins,2023,15,0.647\n',
    })
    const before = JSON.stringify(dataset.comparables)
    render(<App dataset={dataset} path="/team/A" />)
    if (league === 'NBA' || league === 'NFL') {
      expect(screen.getByText('How these similar teams finished their forecast season: their record and observed Doom Score.')).toBeTruthy()
      expect(screen.getByLabelText('Forecast season win rate .647')).toBeTruthy()
      expect(screen.getByLabelText('Forecast season observed Doom Score 15')).toBeTruthy()
      expect(screen.getByText('2023 outcome:')).toBeTruthy()
      expect(screen.queryByText('2024 outcome:')).toBeNull()
      expect(screen.queryByText('What happened the next season: their record, and their doom score')).toBeNull()
    } else {
      expect(screen.getByText('How these similar teams performed in the following season.')).toBeTruthy()
      expect(screen.getByText('Similar team in 2023')).toBeTruthy()
      expect(screen.getByText('2024 outcome:')).toBeTruthy()
      expect(screen.getByText('.647 win rate')).toBeTruthy()
      expect(screen.getByText('Observed Doom Score')).toBeTruthy()
      expect(screen.getByText('15')).toBeTruthy()
    }
    expect(screen.getByText('Miami Dolphins')).toBeTruthy()
    expect(screen.getByText('Similar team in 2023')).toBeTruthy()
    expect(JSON.stringify(dataset.comparables)).toBe(before)
  })

  it('labels NHL season ranges and century boundaries correctly without inventing malformed seasons', () => {
    expect(followingSeasonLabel('2015-16')).toBe('2016–17')
    expect(followingSeasonLabel('1999–00')).toBe('2000–01')
    expect(followingSeasonLabel('2015-2016')).toBe('2016–17')
    expect(followingSeasonLabel('2010')).toBe('2011')
    expect(followingSeasonLabel('2015-18')).toBeNull()
    expect(followingSeasonLabel('Unknown')).toBeNull()
    const dataset = parseDataset({
      scores: 'league,team_id,team_name,season,doom_score_1yr\nNHL,A,Anaheim Ducks,2026-27,68\n',
      comparables: 'team_id,comp_rank,comp_team,comp_season,comp_actual_score_1yr,comp_next_win_pct\nA,1,Carolina Hurricanes,2015-16,72,0.439\n',
    })
    render(<App dataset={dataset} path="/team/A" />)
    expect(screen.getByText('Similar team in 2015–16')).toBeTruthy()
    expect(screen.getByText('2016–17 outcome:')).toBeTruthy()
  })

  it('keeps NBA outcome ranges in the named season and labels missing outcomes honestly', () => {
    const dataset = parseDataset({
      scores: 'league,team_id,team_name,season,doom_score_1yr\nNBA,A,Example Team,2026-27,50\n',
      comparables: 'team_id,comp_rank,comp_team,comp_season,comp_actual_score_1yr,comp_next_win_pct\nA,1,Golden State Warriors,2022-23,,\n',
    })
    render(<App dataset={dataset} path="/team/A" />)
    expect(screen.getByText('Similar team in 2022–23')).toBeTruthy()
    expect(screen.getByText('2022–23 outcome:')).toBeTruthy()
    expect(screen.queryByText('2023–24 outcome:')).toBeNull()
    expect(screen.getByText('Win rate unavailable')).toBeTruthy()
    expect(screen.getByLabelText('Forecast season observed Doom Score not known')).toBeTruthy()
  })
})
