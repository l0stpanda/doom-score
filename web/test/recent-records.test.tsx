import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { csvParse } from 'd3-dsv'
import { addRecentRecords } from '../scripts/recent-records.mjs'
import { parseDataset } from '../src/data'
import { makeModel } from '../src/model'
import App from '../src/App'

const read = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8')
const scores = read('LEO-DATA/doom_nba_nfl_csv/LEO-MODELS/exports/doom_scores_nba_nfl_current.csv')
const inputs = read('LEO-DATA/doom_nba_nfl_csv/LEO-DATA/website_concepts.csv')
afterEach(cleanup)

describe('most recent available season records', () => {
  it('shows the Chargers current snapshot and places them by that same record, preserving the forecast and previous season', () => {
    const output = addRecentRecords(scores, inputs)
    const before = csvParse(scores)
    const after = csvParse(output)
    for (const [i, row] of after.entries()) {
      for (const column of before.columns) expect(row[column]).toBe(before[i][column])
    }
    const model = makeModel(parseDataset({scores:output}), '1yr')
    const team = model.byId.get('NFL-los-angeles-chargers')!
    expect(model.winPct(team)).toBeCloseTo(1 / 11)
    expect(model.standing(team)).toBeCloseTo(100 / 31)
    expect(model.score(team)).toBe(95)
    expect(model.quadrant(team)).toBe('doomedNow')
    expect(team.row?.last_season_win_pct).toBeCloseTo(11 / 17)
    expect(model.recordContext(team)).toBe('2026 · Season so far · Through 2026-12-03')
    render(<App dataset={parseDataset({scores:output})} path="/team/NFL-los-angeles-chargers" />)
    expect(screen.getByRole('heading', {name:'Most recent season'})).toBeTruthy()
    expect(screen.getByText('.091 win rate')).toBeTruthy()
    expect(screen.getByText('2026 · Season so far · Through 2026-12-03')).toBeTruthy()
    expect(screen.queryByText('.647 win rate')).toBeNull()
  })

  it('uses actual NHL wins/games rather than points percentage, preserving completed-season fallbacks and expansion gaps', () => {
    const base = 'league,team_id,season,last_season_win_pct,standing_pct,record_as_of,expansion\n' +
      'NHL,NHL-test,2026-27,0.625,80,2026-12-08,False\n' +
      'MLB,MLB-test,2027,0.500,50,,False\n' +
      'PWHL,PWHL-test,2026-27,0.400,20,,False\n' +
      'PWHL,PWHL-new,2026-27,,30,,True\n'
    const nhl = 'franchise_id,season_id,as_of,games,wins\ntest,20262027,2026-12-08,28,17\n'
    const model = makeModel(parseDataset({scores:addRecentRecords(base, inputs, nhl)}), '1yr')
    expect(model.recordMetric(model.byId.get('NHL-test')!)).toBe('win rate')
    expect(model.winPct(model.byId.get('NHL-test')!)).toBeCloseTo(17 / 28)
    expect(model.winPct(model.byId.get('NHL-test')!)).not.toBe(0.625)
    expect(model.recordContext(model.byId.get('NHL-test')!)).toBe('2026-27 · Season so far · Through 2026-12-08')
    expect(model.recordContext(model.byId.get('MLB-test')!)).toBe('2026 · Latest completed season')
    expect(model.recordContext(model.byId.get('PWHL-test')!)).toBe('2025-26 · Latest completed season')
    const expansion = model.byId.get('PWHL-new')!
    expect(model.winPct(expansion)).toBeNull()
    expect(model.recordContext(expansion)).toBe('No observed season record · Chart x = 0 is a placeholder')
  })

  it('refuses to silently present an older record as current when a required snapshot is missing', () => {
    expect(() => addRecentRecords('league,team_id,season\nNFL,NFL-missing,2026\n', inputs)).toThrow('Missing or invalid current record')
    expect(() => addRecentRecords('league,team_id,season\nNHL,NHL-missing,2026-27\n', inputs)).toThrow('Missing or invalid NHL wins/games')
  })

  it('ranks NHL chart positions by win rate and leaves every PWHL source record unchanged', () => {
    const base = 'league,team_id,season,last_season_win_pct,standing_pct,record_as_of,expansion\n' +
      'NHL,NHL-a,2026-27,0.800,100,2026-12-08,False\n' +
      'NHL,NHL-b,2026-27,0.500,0,2026-12-08,False\n' +
      'NHL,NHL-c,2026-27,0.500,50,2026-12-08,False\n' +
      'PWHL,PWHL-BOS,2026-27,0.700,90,,False\n'
    const nhl = 'franchise_id,season_id,as_of,games,wins\na,20262027,2026-12-08,10,4\nb,20262027,2026-12-08,10,6\nc,20262027,2026-12-08,10,6\n'
    const output = csvParse(addRecentRecords(base, inputs, nhl))
    expect(Number(output[0].recent_standing_pct)).toBe(0)
    expect(Number(output[1].recent_standing_pct)).toBe(75)
    expect(Number(output[2].recent_standing_pct)).toBe(75)
    expect(output[3].recent_win_pct).toBe('0.700')
    expect(output[3].last_season_win_pct).toBe('0.700')
    expect(output.every((row) => row.recent_record_metric === 'win_pct')).toBe(true)
  })
})
