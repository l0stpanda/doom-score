// Adds comp_next_win_pct to the comparables file: each similar past team's win % the season after (shown on the team
// page beside its next-season doom). Used by sync-data.mjs (the served file) and make-fixtures.mjs (test fixtures).
//
// Where the record comes from, per comparable (team, comp_season), with y = the first year of comp_season:
//   1. ADAM-DATA/data/mlb_nhl_model_slim.csv, MLB/NHL: win_pct of the season starting y + 1. Goes back to 2000, so it
//      covers the comparables older than the history file (which starts in 2008).
//   2. otherwise the history file (doom_scores_mlb_nhl.csv, NBA/NFL rows from Leo): last_season_win_pct of the row
//      with season_start_year y + 1. That row's record is the season after the comparable in both files' conventions,
//      though their season labels differ.
// Blank when neither has it (the comparable's next season has not been played, or is not in the data).
import { csvFormat, csvParse } from 'd3-dsv'

export function addNextWinPct(compsText, historyText, slimText) {
  const comps = csvParse(compsText)
  const slim = new Map(csvParse(slimText).map((r) => [`${r.league}-${r.franchise_id}|${r.season_start_year}`, r.win_pct]))
  const hist = new Map(csvParse(historyText).map((r) => [`${r.team_id}|${r.season_start_year}`, r.last_season_win_pct]))
  let found = 0
  for (const r of comps) {
    const y = Number.parseInt(String(r.comp_season).slice(0, 4), 10)
    const key = `${r.comp_team_id}|${y + 1}`
    const v = Number.isFinite(y) ? slim.get(key) || hist.get(key) || '' : ''
    r.comp_next_win_pct = v === '' ? '' : String(Math.round(Number(v) * 1000) / 1000)
    if (r.comp_next_win_pct) found++
  }
  const columns = comps.columns.includes('comp_next_win_pct') ? comps.columns : [...comps.columns, 'comp_next_win_pct']
  return { text: csvFormat(comps, columns) + '\n', found, total: comps.length }
}
