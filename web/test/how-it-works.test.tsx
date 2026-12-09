import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../src/App'
import { parseDataset } from '../src/data'
import { makeModel } from '../src/model'

const dataset = () => parseDataset({scores:
  'league,team_id,team_name,season,doom_score_1yr,doom_score_3yr,score_3yr_lo80,score_3yr_hi80,forecast_as_of\n' +
  'NBA,NBA-demo,Demo Club,2026-27,70,60,10,90,2026-12-03\n' +
  'WNBA,WNBA-demo,Demo Stars,2027,35,,,,\n'})
afterEach(() => {cleanup(); window.history.replaceState(null,'','/')})

describe('How it works and Doom Score explanation', () => {
  for (const path of ['/help','/how-it-works']) {
    it(`serves the complete guide at ${path} and keeps the tips reset working`, () => {
      window.history.replaceState(null,'',path)
      render(<App dataset={dataset()} path={path} />)
      expect(screen.getByRole('heading',{level:1,name:'How it works'})).toBeTruthy()
      for (const name of ['What is Doom Score?','What period does it predict?','How do I read the charts?','How reliable is it?','Where does the data come from?']) {
        expect(screen.getByRole('heading',{name})).toBeTruthy()
      }
      expect(screen.queryByText(/next milestone/)).toBeNull()
      expect(screen.getByText('It is not a probability or a predicted win rate.')).toBeTruthy()
      expect(within(screen.getByRole('list',{name:'Doom Score scale'})).getAllByRole('listitem')).toHaveLength(3)
      const nav=within(screen.getByRole('navigation',{name:'On this page'}))
      expect(nav.getByRole('link',{name:'The score'}).getAttribute('href')).toBe('#doom-score')
      expect(screen.getByRole('link',{name:'How it works'}).getAttribute('href')).toBe('/how-it-works')
      fireEvent.click(screen.getByRole('button',{name:'Show first-time tips again'}))
      expect(screen.getByRole('status').textContent).toContain('Tips will show again.')
    })
  }

  it('reads forecast windows and snapshot dates from data and shows unavailable horizons honestly', () => {
    render(<App dataset={dataset()} path="/how-it-works" />)
    const table=screen.getByRole('table')
    const nba=within(table).getByRole('row',{name:/^NBA /})
    expect(nba.textContent).toContain('2026–27 through 2028–29')
    expect(nba.textContent).toContain('2026-12-03')
    const wnba=within(table).getByRole('row',{name:/^WNBA /})
    expect(wnba.textContent).toContain('2027')
    expect(wnba.textContent).toContain('Unavailable')
    expect(screen.getByText(/Predicting 95 when the observed score was 51/)).toBeTruthy()
    expect(screen.getByRole('link',{name:'Download current score data (CSV)'}).getAttribute('href')).toBe('/data/doom_scores_all_leagues.csv')
  })

  it('adds a meaning link and an exact forecast season next to each team-page score', () => {
    render(<App dataset={dataset()} path="/team/NBA-demo" />)
    expect(screen.getByRole('link',{name:'What does this score mean?'}).getAttribute('href')).toBe('/how-it-works#doom-score')
    expect(screen.getByText('One-season outlook · 2026–27')).toBeTruthy()
    expect(screen.getByText('70')).toBeTruthy()
    const model=makeModel(dataset(),'3yr')
    expect(model.forecastWindow(model.byId.get('NBA-demo')!)).toBe('2026–27 through 2028–29')
    expect(model.forecastWindow(model.byId.get('WNBA-demo')!,'1yr')).toBe('2027')
  })
})
