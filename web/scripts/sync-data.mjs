// Copies model outputs from the repo into public/data so the site always serves the latest files.
// Runs automatically before `dev` and `build`. WNBA/PWHL rows reach the all-leagues file through
// ADAM-DATA/scripts/ben_both_pillars.py, which reruns BEN-MODELS/02_doom_model.ipynb from origin/ben.
// NBA/NFL rows (Leo) are appended here from LEO-DATA, so neither model's export overwrites the other.
// Columns and meaning: ADAM-DATA/docs/FRONTEND_DATA.md
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { csvFormat, csvParse } from 'd3-dsv'
import { addNextWinPct } from './comp-records.mjs'
import { addRecentRecords } from './recent-records.mjs'
import { addTeamLocations } from './team-locations.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '../..')
const outDir = resolve(here, '../public/data')

const LEO = 'LEO-DATA/doom_nba_nfl_csv/LEO-MODELS/exports'
// [served file, Leo's NBA/NFL file appended to it (same columns, plus a few extra the site ignores)]
const files = [
  ['ADAM-DATA/exports/doom_scores_all_leagues.csv', `${LEO}/doom_scores_nba_nfl_current.csv`], // every scored team, current season (main file)
  ['ADAM-DATA/exports/doom_scores_mlb_nhl.csv', `${LEO}/doom_scores_nba_nfl_history.csv`], // history: every past season, predicted vs actual
  ['ADAM-DATA/exports/comparables_current.csv', `${LEO}/comparables_current.csv`], // 3 similar past team-seasons per team
  ['ADAM-DATA/exports/teams_current.csv'], // registry: city, region, monogram, lat/lon
  ['ADAM-DATA/map/data/regions.topo.json'], // region shapes
]

/** Rows of `extra` appended to `base`; columns = base's, then any new ones. Refuses a team id in both files. */
function appendCsv(base, extra) {
  const a = csvParse(readFileSync(resolve(repoRoot, base), 'utf8'))
  const b = csvParse(readFileSync(resolve(repoRoot, extra), 'utf8'))
  if (base.includes('doom_scores_all_leagues')) {
    const ids = new Set(a.map((r) => r.team_id))
    const dup = b.filter((r) => ids.has(r.team_id)).map((r) => r.team_id)
    if (dup.length) throw new Error(`${extra}: team ids already in ${base}: ${dup.join(', ')}`)
  }
  const columns = [...a.columns, ...b.columns.filter((c) => !a.columns.includes(c))]
  return { text: csvFormat([...a, ...b], columns) + '\n', n: b.length }
}

rmSync(outDir, { recursive: true, force: true }) // no stale files from older syncs
mkdirSync(outDir, { recursive: true })
for (const [f, extra] of files) {
  const out = resolve(outDir, f.split('/').pop())
  if (!extra) {
    copyFileSync(resolve(repoRoot, f), out)
    console.log(`synced ${f}`)
    continue
  }
  const { text, n } = appendCsv(f, extra)
  writeFileSync(out, text)
  console.log(`synced ${f} + ${n} rows from ${extra.split('/').pop()}`)
}

// Append only missing geographic metadata. Upstream registry/model files stay untouched.
{
  const registry = resolve(outDir, 'teams_current.csv')
  writeFileSync(registry, addTeamLocations(
    readFileSync(registry, 'utf8'),
    readFileSync(resolve(here, '../data/team_locations.csv'), 'utf8'),
    readFileSync(resolve(outDir, 'doom_scores_all_leagues.csv'), 'utf8'),
  ))
}

// The most recent observed record belongs to the display layer, not the model's
// previous-season inputs. Keep original export fields intact for reproducibility.
{
  const scores = resolve(outDir, 'doom_scores_all_leagues.csv')
  writeFileSync(scores, addRecentRecords(
    readFileSync(scores, 'utf8'),
    readFileSync(resolve(repoRoot, 'LEO-DATA/doom_nba_nfl_csv/LEO-DATA/website_concepts.csv'), 'utf8'),
    readFileSync(resolve(repoRoot, 'ADAM-DATA/data/nhl_live_standings.csv'), 'utf8'),
  ))
}

// each comparable's record the season after (scripts/comp-records.mjs)
{
  const comps = resolve(outDir, 'comparables_current.csv')
  const { text, found, total } = addNextWinPct(
    readFileSync(comps, 'utf8'),
    readFileSync(resolve(outDir, 'doom_scores_mlb_nhl.csv'), 'utf8'),
    readFileSync(resolve(repoRoot, 'ADAM-DATA/data/mlb_nhl_model_slim.csv'), 'utf8'),
  )
  writeFileSync(comps, text)
  console.log(`comparables: next-season record for ${found} of ${total}`)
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
