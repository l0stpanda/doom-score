// Copies model outputs from the repo into public/data so the site always
// serves the latest CSVs. Runs automatically before `dev` and `build`.
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, '../..')
const outDir = resolve(here, '../public/data')

const files = ['BEN-MODELS/doom_scores_current.csv']

mkdirSync(outDir, { recursive: true })
for (const f of files) {
  const src = resolve(repoRoot, f)
  copyFileSync(src, resolve(outDir, f.split('/').pop()))
  console.log(`synced ${f}`)
}
