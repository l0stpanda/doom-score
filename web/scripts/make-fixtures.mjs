// Writes test/fixtures/: variants of the main CSV (build prompt section 7). Rerun when the data changes.
//   node scripts/make-fixtures.mjs
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { csvFormat, csvParse } from 'd3-dsv'
import { addNextWinPct } from './comp-records.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repo = resolve(here, '../..')
const out = resolve(here, '../test/fixtures')
mkdirSync(out, { recursive: true })

const exp = (f) => resolve(repo, 'ADAM-DATA/exports', f)
const main = csvParse(readFileSync(exp('doom_scores_all_leagues.csv'), 'utf8'))
const write = (name, rows, columns) => writeFileSync(resolve(out, name), csvFormat(rows, columns) + '\n')

// 1. the real file (+ the side files every fixture shares)
write('scores_real.csv', main, main.columns)
for (const f of ['doom_scores_mlb_nhl.csv', 'comparables_current.csv', 'teams_current.csv']) copyFileSync(exp(f), resolve(out, f))
const fixtureComps = resolve(out, 'comparables_current.csv')
writeFileSync(fixtureComps, addNextWinPct(readFileSync(fixtureComps, 'utf8'), readFileSync(exp('doom_scores_mlb_nhl.csv'), 'utf8'),
  readFileSync(resolve(repo, 'ADAM-DATA/data/mlb_nhl_model_slim.csv'), 'utf8')).text)
copyFileSync(resolve(repo, 'ADAM-DATA/map/data/regions.topo.json'), resolve(out, 'regions.topo.json'))
copyFileSync(resolve(here, '../public/data/logos.json'), resolve(out, 'logos.json')) // run sync-data first

// 6. every score set to 50: no region stands out, so the map headline flips to "not very regional"
write('scores_flat.csv', main.map((r) => ({ ...r, doom_score_1yr: '50', doom_score_3yr: r.doom_score_3yr ? '50' : '' })), main.columns)

// 3. every 3-season column removed
const no3 = main.columns.filter((c) => !c.includes('3yr'))
write('scores_no_3yr.csv', main, no3)

// 4. one pillar column removed entirely, in every view
const noPillar = main.columns.filter((c) => !c.endsWith('_Finances'))
write('scores_no_finances.csv', main, noPillar)

// 2. demo NBA/NFL rows (seeded), added to the real file; 2b = same rows without the demo flag (= real scores arrive)
const teams = csvParse(readFileSync(exp('teams_current.csv'), 'utf8'))
let seed = 20261203
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296)
const pillars = ['Record', 'Rebuild', 'Continuity', 'Finances', 'Age', 'Star dependence', 'Context', 'Contracts']
const demoRows = teams
  .filter((t) => !main.some((m) => m.team_id === t.team_id))
  .map((t) => {
    const standing = Math.round(rand() * 1000) / 10
    const z = (50 - standing) / 30 + (rand() - 0.5)
    const score = Math.max(1, Math.min(100, Math.round(100 / (1 + Math.exp(-1.7 * z)))))
    const r = { league: t.league, team_id: t.team_id, team_name: t.team_name, season: '2027', source: 'Demo',
      expansion: 'False', last_season_win_pct: (0.3 + standing / 250).toFixed(3), standing_pct: String(standing),
      doom_score_1yr: String(score), demo: 'True' }
    for (const p of pillars) {
      r[`stand_${p}`] = (rand() * 3 - 1.5).toFixed(2)
      r[`drive_1yr_${p}`] = ((z / pillars.length) + (rand() - 0.5) * 0.2).toFixed(3)
    }
    return r
  })
const withDemo = [...main.columns, 'demo']
write('scores_demo.csv', [...main, ...demoRows], withDemo)
write('scores_demo_unflagged.csv', [...main, ...demoRows.map((r) => ({ ...r, demo: '' }))], withDemo)
console.log(`fixtures written to ${out} (${demoRows.length} demo rows)`)
