// Downloads every current team's official logo into public/logos/<team_id>.svg|png (committed; the site serves its
// own copies and never hotlinks league CDNs). Sources: ADAM-DATA/map/data_src/team_logos.csv (league, franchise_id,
// team, logo_url); team_id = <league>-<franchise_id>. Existing files are kept. Run by hand: `npm run logos`.
// Accepted: SVG, or PNG at least 128px wide with transparency. Anything else is reported and the site shows the
// team's monogram on the same disc. public/data/logos.json is written by sync-data.mjs from what is in public/logos.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { csvParse } from 'd3-dsv'

const here = dirname(fileURLToPath(import.meta.url))
const src = resolve(here, '../../ADAM-DATA/map/data_src/team_logos.csv')
const out = resolve(here, '../public/logos')
mkdirSync(out, { recursive: true })

// The NFL's rotating TB endpoint can serve the Bucco Bruce throwback mark.
// Keep the standard pirate-flag asset for this site's current-team display.
const logoOverrides = {
  'NFL-tampa-bay-buccaneers': 'https://a.espncdn.com/i/teamlogos/nfl/500/tb.png',
}

/** PNG: width >= 128 and an alpha channel (colour type 4/6, or a tRNS chunk). */
function pngOk(b) {
  if (b.length < 33 || b.readUInt32BE(0) !== 0x89504e47) return 'not a PNG'
  const w = b.readUInt32BE(16)
  const colourType = b[25]
  if (w < 128) return `only ${w}px wide`
  if (colourType !== 4 && colourType !== 6 && !b.includes(Buffer.from('tRNS'))) return 'no transparency'
  return null
}

const rows = csvParse(readFileSync(src, 'utf8'))
const fails = []
let got = 0
for (const r of rows) {
  const id = `${r.league}-${r.franchise_id}`
  const logoUrl = logoOverrides[id] ?? r.logo_url
  const ext = logoUrl.toLowerCase().endsWith('.png') ? 'png' : 'svg'
  const file = resolve(out, `${id}.${ext}`)
  if (existsSync(file) && statSync(file).size > 0) continue
  try {
    const res = await fetch(logoUrl, { headers: { 'User-Agent': 'doom-viz-build/0.1' } })
    const b = Buffer.from(await res.arrayBuffer())
    const why = !res.ok ? `HTTP ${res.status}` : ext === 'svg' ? (b.subarray(0, 4000).toString().toLowerCase().includes('<svg') ? null : 'not an SVG') : pngOk(b)
    if (why) fails.push(`${id}: ${why}`)
    else {
      writeFileSync(file, b)
      got++
    }
  } catch (e) {
    fails.push(`${id}: ${e.message}`)
  }
  await new Promise((ok) => setTimeout(ok, 150))
}
console.log(`logos: ${got} downloaded, ${rows.length - fails.length} of ${rows.length} present`)
for (const f of fails) console.log('  no logo (monogram):', f)
