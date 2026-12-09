// Copies model outputs from the repo into public/data so the site always serves the latest files.
// Runs automatically before `dev` and `build`. WNBA/PWHL rows reach the all-leagues file through
// ADAM-DATA/scripts/ben_both_pillars.py, which reruns BEN-MODELS/02_doom_model.ipynb from origin/ben.
// Columns and meaning: ADAM-DATA/docs/FRONTEND_DATA.md
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { csvFormat, csvParse } from 'd3-dsv'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '../..')
const outDir = resolve(here, '../public/data')

const files = [
  'ADAM-DATA/exports/doom_scores_all_leagues.csv', // every scored team, current season (main file)
  'ADAM-DATA/exports/doom_scores_mlb_nhl.csv', // history: every past season, predicted vs actual
  'ADAM-DATA/exports/comparables_current.csv', // 3 similar past team-seasons per team
  'ADAM-DATA/exports/teams_current.csv', // registry: city, region, monogram, lat/lon
  'ADAM-DATA/map/data/regions.topo.json', // region shapes
]

// NBA/NFL exports stay owned by Leo. Merge at build time so a later Adam/Ben
// model refresh cannot accidentally erase the NBA/NFL integration.
const leagueAdditions = {
  'doom_scores_all_leagues.csv': ['doom_scores_nba_nfl_current.csv', ['team_id']],
  'doom_scores_mlb_nhl.csv': ['doom_scores_nba_nfl_history.csv', ['team_id', 'season_start_year']],
  'comparables_current.csv': ['comparables_current.csv', ['team_id', 'comp_rank']],
}

rmSync(outDir, { recursive: true, force: true }) // no stale files from older syncs
mkdirSync(outDir, { recursive: true })
for (const f of files) {
  const src = resolve(repoRoot, f)
  const name = f.split('/').pop()
  const addition = leagueAdditions[name]
  const extra = addition && resolve(repoRoot, 'LEO-MODELS/exports', addition[0])
  if (extra && existsSync(extra)) {
    const base = csvParse(readFileSync(src, 'utf8'))
    const incoming = csvParse(readFileSync(extra, 'utf8'))
    const key = (row) => addition[1].map((column) => {
      if (!row[column]) throw new Error(`${extra}: missing join key ${column}`)
      return row[column]
    }).join('|')
    const merged = new Map(base.map((row) => [key(row), row]))
    const seen = new Set()
    for (const row of incoming) {
      const league = row.league || row.team_id?.split('-')[0]
      if (!['NBA', 'NFL'].includes(league)) throw new Error(`${extra}: only NBA/NFL rows are allowed`)
      const id = key(row)
      if (seen.has(id)) throw new Error(`${extra}: duplicate key ${id}`)
      seen.add(id)
      merged.set(id, row)
    }
    const columns = [...new Set([...base.columns, ...incoming.columns])]
    writeFileSync(resolve(outDir, name), csvFormat([...merged.values()], columns) + '\n')
    console.log(`merged ${incoming.length} NBA/NFL rows into ${name}`)
  } else {
    copyFileSync(src, resolve(outDir, name))
  }
  console.log(`synced ${f}`)
}

// logo manifest (team_id -> path) from the committed files in public/logos; teams not listed show their monogram
const logoDir = resolve(here, '../public/logos')
const logos = {}
for (const f of readdirSync(logoDir).sort()) {
  const m = f.match(/^(.+)\.(svg|png)$/)
  if (m) logos[m[1]] = `/logos/${f}`
}
writeFileSync(resolve(outDir, 'logos.json'), JSON.stringify(logos, null, 1) + '\n')
console.log(`logos.json: ${Object.keys(logos).length} logos`)
