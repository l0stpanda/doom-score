import { csvParse } from 'd3-dsv'
import type { Topology } from 'topojson-specification'

// ---- Ben's original loader (WNBA/PWHL file); kept so nothing that uses it breaks ----
export type DoomRow = {
  league: string
  team_id: string
  team_name: string
  season: string
  doom_score: number
  last_season_win_pct: number | null
  expansion: boolean
  [component: string]: string | number | boolean | null
}

export async function loadDoomScores(): Promise<DoomRow[]> {
  const res = await fetch('/data/doom_scores_current.csv')
  if (!res.ok) throw new Error(`Failed to load doom scores (${res.status})`)
  return csvParse(await res.text()).map((r) => ({
    ...cells(r),
    league: r.league ?? '',
    team_id: r.team_id ?? '',
    team_name: r.team_name ?? '',
    season: r.season ?? '',
    doom_score: Number(r.doom_score),
    last_season_win_pct: num(r.last_season_win_pct),
    expansion: r.expansion === 'True',
  }))
}

// ---- The site's dataset (columns: ADAM-DATA/docs/FRONTEND_DATA.md) ----
export type Cell = string | number | boolean | null
export type Row = Record<string, Cell>

/** Raw text of every file the site reads; tests pass fixtures straight in. */
export interface SourceTexts {
  scores: string // doom_scores_all_leagues.csv
  history?: string // doom_scores_mlb_nhl.csv
  comparables?: string // comparables_current.csv
  teams?: string // teams_current.csv
  topo?: string // regions.topo.json (region shapes for the map)
  logos?: string // logos.json: team_id -> /logos/<team_id>.svg|png (written by scripts/sync-data.mjs)
}

export interface Dataset {
  scores: Row[]
  scoreColumns: Set<string> // columns present in the scores file (a removed column = not measured anywhere)
  history: Row[]
  comparables: Row[]
  registry: Row[]
  logos: Record<string, string>
  topo: Topology | null
}

const num = (v: string | undefined): number | null => (v === undefined || v === '' ? null : Number(v))

/** Blank -> null (never 0); numbers -> number; True/False -> boolean; everything else stays text. */
function cell(v: string | undefined): Cell {
  if (v === undefined || v === '') return null
  if (v === 'True' || v === 'False') return v === 'True'
  const n = Number(v)
  return Number.isFinite(n) && /^-?[\d.]+(e-?\d+)?$/i.test(v) ? n : v
}

function cells(r: Record<string, string | undefined>): Row {
  const out: Row = {}
  for (const k of Object.keys(r)) out[k] = cell(r[k])
  return out
}

function parse(text: string | undefined): { rows: Row[]; columns: string[] } {
  if (!text) return { rows: [], columns: [] }
  const parsed = csvParse(text)
  return { rows: parsed.map(cells), columns: parsed.columns }
}

export function parseDataset(src: SourceTexts): Dataset {
  const scores = parse(src.scores)
  return {
    scores: scores.rows,
    scoreColumns: new Set(scores.columns),
    history: parse(src.history).rows,
    comparables: parse(src.comparables).rows,
    registry: parse(src.teams).rows,
    logos: src.logos ? (JSON.parse(src.logos) as Record<string, string>) : {},
    topo: src.topo ? (JSON.parse(src.topo) as Topology) : null,
  }
}

async function text(path: string, required: boolean): Promise<string | undefined> {
  const res = await fetch(path)
  if (!res.ok) {
    if (required) throw new Error(`Failed to load ${path} (${res.status})`)
    return undefined
  }
  return res.text()
}

export async function loadDataset(): Promise<Dataset> {
  const [scores, history, comparables, teams, logos, topo] = await Promise.all([
    text('/data/doom_scores_all_leagues.csv', true),
    text('/data/doom_scores_mlb_nhl.csv', false),
    text('/data/comparables_current.csv', false),
    text('/data/teams_current.csv', false),
    text('/data/logos.json', false),
    text('/data/regions.topo.json', false),
  ])
  return parseDataset({ scores: scores!, history, comparables, teams, logos, topo })
}
