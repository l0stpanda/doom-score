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
  it('switches team scores, years, and contribution horizon together and returns to one season', () => {
    render(<App dataset={dataset()} path="/team/NBA-demo" />)
    fireEvent.click(screen.getByRole('button',{name:'Three seasons',exact:true}))
    expect(screen.getByRole('button',{name:'Three seasons',exact:true}).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('Three-season outlook · 2026–27 through 2028–29')).toBeTruthy()
    expect(screen.getByRole('heading',{name:'Why 60?'})).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('WNBA')
    fireEvent.click(screen.getByRole('button',{name:'One season',exact:true}))
    expect(screen.getByRole('heading',{name:'Why 70?'})).toBeTruthy()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('does not substitute a one-season score when the selected three-season forecast is missing', () => {
    render(<App dataset={dataset()} path="/team/WNBA-demo" />)
    fireEvent.click(screen.getByRole('button',{name:'Three seasons',exact:true}))
    expect(screen.getByText('No three-season outlook for this league yet.')).toBeTruthy()
    expect(screen.queryByRole('heading',{name:'Why 35?'})).toBeNull()
    fireEvent.click(screen.getByRole('button',{name:'One season',exact:true}))
    expect(screen.getByRole('heading',{name:'Why 35?'})).toBeTruthy()
  })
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

  it.each([
    ['NBA','2026-27','2026–27 through 2028–29'],
    ['NFL','2026','2026 through 2028'],
    ['MLB','2027','2027 through 2029'],
    ['NHL','2026-27','2026–27 through 2028–29'],
  ])('shows the actual three-season window for %s', (league, season, window) => {
    const data = parseDataset({scores:`league,team_id,team_name,season,doom_score_1yr,doom_score_3yr\n${league},A,Example Team,${season},70,60\n`})
    render(<App dataset={data} path="/team/A" />)
    const section = screen.getByRole('heading',{name:'Three-season outlook',exact:true}).closest('section')!
    expect(within(section).getByText(window)).toBeTruthy()
    expect(within(section).getByText('Average outlook across these three seasons.')).toBeTruthy()
    expect(within(section).getByText('60')).toBeTruthy()
    expect(screen.queryByRole('heading',{name:'Three seasons out'})).toBeNull()
  })

  it('does not show a made-up range of years for a league without a three-season forecast', () => {
    render(<App dataset={dataset()} path="/team/WNBA-demo" />)
    const section = screen.getByRole('heading',{name:'Three-season outlook',exact:true}).closest('section')!
    expect(section.textContent).toContain('No three-season outlook for this league yet.')
    expect(section.querySelector('.forecast-context')).toBeNull()
  })

  it('keeps an available three-season section when viewing the three-season model', () => {
    render(<App dataset={dataset()} horizon="3yr" path="/team/NBA-demo" />)
    const section = screen.getByRole('heading',{name:'Three-season outlook',exact:true}).closest('section')!
    expect(within(section).getByText('2026–27 through 2028–29')).toBeTruthy()
    expect(within(section).queryByText('No three-season outlook for this league yet.')).toBeNull()
  })
})
