import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { csvFormat, csvParse } from 'd3-dsv'
import { addTeamLocations } from '../scripts/team-locations.mjs'
import { parseDataset } from '../src/data'
import { makeModel } from '../src/model'
import { regionStats } from '../src/regions'

const read = (path: string) => readFileSync(resolve(__dirname, '../..', path), 'utf8')
const original = read('ADAM-DATA/exports/teams_current.csv')
const locations = read('web/data/team_locations.csv')
const base = csvParse(read('ADAM-DATA/exports/doom_scores_all_leagues.csv'))
const leo = csvParse(read('LEO-DATA/doom_nba_nfl_csv/LEO-MODELS/exports/doom_scores_nba_nfl_current.csv'))
const scores = csvFormat([...base, ...leo], [...new Set([...base.columns, ...leo.columns])])

describe('missing team geography', () => {
  it('locates all151 scored teams while preserving all124 original registry rows exactly', () => {
    const output = addTeamLocations(original, locations, scores)
    const rows = csvParse(output)
    expect(rows).toHaveLength(151)
    expect(new Set(rows.map((row) => row.team_id)).size).toBe(151)
    const byId = new Map(rows.map((row) => [row.team_id, row]))
    for (const row of csvParse(original)) expect(byId.get(row.team_id)).toEqual(row)
    const model = makeModel(parseDataset({scores, teams:output}), '1yr')
    for (const [league, count] of [['WNBA',15],['PWHL',12]] as const) {
      const teams = model.teams.filter((team) => team.league === league)
      expect(teams).toHaveLength(count)
      expect(teams.every((team) => team.lat !== null && team.lon !== null && team.regionId && team.city)).toBe(true)
      expect([...regionStats(model, teams).values()].reduce((sum, region) => sum + region.teams.length, 0)).toBe(count)
    }
    expect(model.byId.get('PWHL-BOS')!.regionId).toBe('new-england')
    expect(model.byId.get('PWHL-HAM')!.regionId).toBe('golden-horseshoe')
    expect(model.byId.get('WNBA-GSV')!.regionId).toBe('norcal')
    expect(model.byId.get('WNBA-CON')!.city).toBe('Uncasville')
  })

  it('is idempotent and refuses duplicate or invalid location metadata', () => {
    const output = addTeamLocations(original, locations, scores)
    expect(addTeamLocations(output, locations, scores)).toBe(output)
    const rows = csvParse(locations)
    expect(() => addTeamLocations(original, csvFormat([...rows, rows[0]], rows.columns), scores)).toThrow('Duplicate location')
    expect(() => addTeamLocations(original, csvFormat([{...rows[0],lat:'999'}, ...rows.slice(1)],rows.columns),scores)).toThrow('Invalid coordinates')
    expect(() => addTeamLocations(original, csvFormat([{...rows[0],region_id:'unknown'}, ...rows.slice(1)],rows.columns),scores)).toThrow('Invalid coordinates')
  })
})
