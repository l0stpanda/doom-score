import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../src/App'
import { parseDataset } from '../src/data'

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
      expect(screen.queryByText('What happened the next season: their record, and their doom score')).toBeNull()
    } else {
      expect(screen.getByText('What happened the next season: their record, and their doom score')).toBeTruthy()
      expect(screen.getByLabelText('Next season win rate .647')).toBeTruthy()
      expect(screen.getByLabelText('Next season doom 15')).toBeTruthy()
    }
    expect(screen.getByText('Miami Dolphins, 2023')).toBeTruthy()
    expect(JSON.stringify(dataset.comparables)).toBe(before)
  })
})
