// Copies model outputs from the repo into public/data so the site always
// serves the latest files. Runs automatically before `dev` and `build`.
// Columns and meaning: ADAM-DATA/docs/FRONTEND_DATA.md
import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '../..')
const outDir = resolve(here, '../public/data')

const files = [
  'BEN-MODELS/doom_scores_current.csv',
  'ADAM-DATA/exports/doom_scores_all_leagues.csv', // every scored team, current season (main file)
  'ADAM-DATA/exports/doom_scores_mlb_nhl.csv', // history: every past season, predicted vs actual
  'ADAM-DATA/exports/comparables_current.csv', // 3 similar past team-seasons per team
  'ADAM-DATA/exports/teams_current.csv', // registry: city, region, monogram, lat/lon
  'ADAM-DATA/map/data/regions.topo.json', // region shapes
]

mkdirSync(outDir, { recursive: true })
for (const f of files) {
  const src = resolve(repoRoot, f)
  copyFileSync(src, resolve(outDir, f.split('/').pop()))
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
