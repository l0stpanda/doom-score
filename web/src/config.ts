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
// open decision 3: score-based bands, one SD either side of average; colours are Ben's palette
export const BANDS: Band[] = [
  { min: 1, max: 15, key: 'safe', label: 'Safe', color: '#1c5cab' },
  { min: 16, max: 49, key: 'safer', label: 'Safer than average', color: '#86b6ef' },
  { min: 50, max: 84, key: 'worse', label: 'More doomed than average', color: '#f3a27f' },
  { min: 85, max: 100, key: 'doomed', label: 'Doomed', color: '#c04a17' },
]
export const NEUTRAL = '#f0efec'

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
