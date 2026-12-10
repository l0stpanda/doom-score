import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { chartLayout } from '../src/layout'
import { makeModel } from '../src/model'
import { parseDataset } from '../src/data'
import { storyTeams } from '../src/storylines'

const scores = readFileSync(resolve(__dirname, '../../ADAM-DATA/exports/doom_scores_all_leagues.csv'), 'utf8')

describe('PWHL expansion chart placeholders (#11)', () => {
  it('places all four missing-record expansion teams at x=0 without inventing records or changing forecasts', () => {
    const data = parseDataset({scores})
    const before = JSON.stringify(data.scores)
    for (const horizon of ['1yr','3yr'] as const) {
      const model = makeModel(data, horizon)
      const expansion = model.teams.filter((t) => t.league === 'PWHL' && t.expansion)
      for (const story of ['fools-gold', 'better-days'] as const) {
        expect(storyTeams(model, model.teams, story).some((t) => expansion.includes(t))).toBe(false)
      }
      expect(expansion.map((t) => t.id).sort()).toEqual(['PWHL-DET','PWHL-HAM','PWHL-SJ','PWHL-VGS'])
      for (const team of expansion) {
        expect(model.standing(team)).toBe(0)
        expect(model.winPct(team)).toBeNull()
        expect(model.quadrant(team)).toBeNull()
        expect(model.score(team)).toBe(team.row?.[`doom_score_${horizon}`] ?? null)
        expect(model.recordContext(team)).toContain('Chart x = 0 is a placeholder')
      }
      if (horizon === '1yr') {
        const layout = chartLayout(model, model.teams, 900, 420, 20)
        for (const team of expansion) {
          const position = layout.pos.get(team.id)!
          // Decluttered logos keep a leader anchored at their true x=0 location.
          expect(position.x).toBe(layout.plot.l)
          expect(position.anchor?.[0] ?? position.x).toBe(layout.plot.l)
        }
      }
      const boston = model.byId.get('PWHL-BOS')!
      expect(model.standing(boston)).toBe(boston.row?.standing_pct)
      expect(model.winPct(boston)).toBe(0.7)
    }
    expect(JSON.stringify(data.scores)).toBe(before)
  })

  it('uses observed standings when an expansion team gains a record, including a genuine zero win rate', () => {
    const model = makeModel(parseDataset({scores:
      'league,team_id,team_name,expansion,doom_score_1yr,standing_pct,last_season_win_pct,recent_win_pct,recent_standing_pct\n' +
      'PWHL,new,New Team,True,60,35,,0,12\n' +
      'WNBA,other,Other League,True,60,35,,,\n'}),'1yr')
    expect(model.standing(model.byId.get('new')!)).toBe(12)
    expect(model.winPct(model.byId.get('other')!)).toBeNull()
    expect(model.standing(model.byId.get('other')!)).toBe(35)
  })
})
