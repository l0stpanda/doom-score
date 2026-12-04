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

function parseCsv(text: string): Record<string, string>[] {
  const [header, ...lines] = text.trim().split(/\r?\n/)
  const cols = header.split(',')
  return lines.map((line) => {
    const cells = line.split(',')
    return Object.fromEntries(cols.map((c, i) => [c, cells[i] ?? '']))
  })
}

const num = (v: string) => (v === '' ? null : Number(v))

export async function loadDoomScores(): Promise<DoomRow[]> {
  const res = await fetch('/data/doom_scores_current.csv')
  if (!res.ok) throw new Error(`Failed to load doom scores (${res.status})`)
  return parseCsv(await res.text()).map((r) => {
    const row: DoomRow = {
      ...r,
      league: r.league,
      team_id: r.team_id,
      team_name: r.team_name,
      season: r.season,
      doom_score: Number(r.doom_score),
      last_season_win_pct: num(r.last_season_win_pct),
      expansion: r.expansion === 'True',
    }
    return row
  })
}
