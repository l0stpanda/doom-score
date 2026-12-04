// Everything the team may still change lives here (ADAM-DATA/docs/MERGE_DECISIONS.md).

export type Horizon = '1yr' | '3yr'
export const HORIZON: Horizon = '1yr' // open decision 1: default next season
export const PILLAR_VIEW: 'both' | 'drive' | 'stand' = 'both' // open decision 2

export const PILLARS = [
  'Record',
  'Rebuild',
  'Continuity',
  'Finances',
  'Age',
  'Star dependence',
  'Context',
  'Contracts',
] as const
export type Pillar = (typeof PILLARS)[number]

export type BandKey = 'safe' | 'safer' | 'worse' | 'doomed'
export interface Band {
  min: number
  max: number
  key: BandKey
  label: string
  color: string
}
// open decision 3: score-based bands, one SD either side of average. Colours are CSS variables so they follow the
// theme; the hex values (dark and light) live in index.css and are checked for contrast and colour blindness there.
export const BANDS: Band[] = [
  { min: 1, max: 15, key: 'safe', label: 'Safe', color: 'var(--band-safe)' },
  { min: 16, max: 49, key: 'safer', label: 'Safer than average', color: 'var(--band-safer)' },
  { min: 50, max: 84, key: 'worse', label: 'More doomed than average', color: 'var(--band-worse)' },
  { min: 85, max: 100, key: 'doomed', label: 'Doomed', color: 'var(--band-doomed)' },
]
/** Team mark sizes (px): crowded charts, lists, drawer and team page header. */
export const MARK = { chart: 20, list: 28, header: 56 } as const

/** Ring colour for teams without a score. */
export const NEUTRAL = 'var(--unscored)'

export type QuadrantKey = 'doomedNow' | 'cliff' | 'rising' | 'contender'
// working names; copy only, change freely
export const QUADRANTS: Record<QuadrantKey, string> = {
  doomedNow: 'Truly doomed', // standing < 50, score >= 50
  cliff: 'Fool’s gold', // standing >= 50, score >= 50
  rising: 'Hope', // standing < 50, score < 50
  contender: 'Dynasty', // standing >= 50, score < 50
}

// points between hottest and coolest region before we call doom "regional"
export const REGION_GAP_THRESHOLD = 15

// per-league notes: data, not logic (shown once in the team panel)
export const LEAGUE_NOTES: Record<string, string> = {
  PWHL: 'This league’s model learned from only 12 past team-seasons.',
}
