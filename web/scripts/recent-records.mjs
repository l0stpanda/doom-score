// Display-only records. Preserve model exports and historical inputs; do not refit scores.
import { csvFormat, csvParse } from 'd3-dsv'

const number = (value) => value === '' || value == null ? null : Number(value)
const validPct = (value, max = 1) => value !== null && Number.isFinite(value) && value >= 0 && value <= max
const previousSeason = (season) => {
  const text = String(season)
  if (/^\d{4}$/.test(text)) return String(Number(text) - 1)
  if (/^\d{4}-\d{2}$/.test(text)) return `${Number(text.slice(0, 4)) - 1}-${text.slice(2, 4)}`
  return ''
}

export function addRecentRecords(scoresText, conceptsText, nhlStandingsText = '') {
  const scores = csvParse(scoresText)
  const inputs = new Map()
  for (const row of csvParse(conceptsText)) {
    const key = `${row.team_id}|${row.season}`
    if (inputs.has(key)) throw new Error(`Duplicate record snapshot: ${key}`)
    inputs.set(key, row)
  }
  const nhl = new Map()
  for (const record of csvParse(nhlStandingsText)) {
    const season = `${String(record.season_id).slice(0, 4)}-${String(record.season_id).slice(-2)}`
    const key = `NHL-${record.franchise_id}|${season}`
    if (nhl.has(key)) throw new Error(`Duplicate NHL standings record: ${key}`)
    nhl.set(key, record)
  }
  const nhlRecord = (row) => {
    const record = nhl.get(`${row.team_id}|${row.season}`)
    const games = number(record?.games), wins = number(record?.wins)
    if (!record || !Number.isInteger(games) || games <= 0 || !Number.isInteger(wins) || wins < 0 || wins > games || !/^\d{4}-\d{2}-\d{2}$/.test(record.as_of)) {
      throw new Error(`Missing or invalid NHL wins/games for ${row.team_id} ${row.season}`)
    }
    return { record, rate: wins / games }
  }
  for (const row of scores) {
    row.recent_record_metric = 'win_pct'
    if (['NBA', 'NFL'].includes(row.league)) {
      const input = inputs.get(`${row.team_id}|${row.season}`)
      const rate = number(input?.raw_current_standing_lpct)
      const rank = number(input?.current_standing_lpct)
      if (!input || !validPct(rate) || !validPct(rank, 100) || !/^\d{4}-\d{2}-\d{2}$/.test(input.snapshot_cutoff)) {
        throw new Error(`Missing or invalid current record for ${row.team_id} ${row.season}`)
      }
      row.recent_win_pct = String(rate)
      row.recent_standing_pct = String(rank)
      row.recent_record_season = input.season
      row.recent_record_as_of = input.snapshot_cutoff
      row.recent_record_kind = 'current'
    } else if (row.league === 'NHL') {
      const {record, rate} = nhlRecord(row)
      const cohort = scores.filter((team) => team.league === 'NHL' && team.season === row.season).map((team) => nhlRecord(team).rate)
      const lower = cohort.filter((value) => value < rate).length
      const tied = cohort.filter((value) => value === rate).length
      row.recent_win_pct = String(rate)
      row.recent_standing_pct = String(cohort.length > 1 ? 100 * (lower + (tied - 1) / 2) / (cohort.length - 1) : 50)
      row.recent_record_season = row.season
      row.recent_record_as_of = record.as_of
      row.recent_record_kind = 'current'
    } else {
      const observed = validPct(number(row.last_season_win_pct))
      row.recent_win_pct = observed ? row.last_season_win_pct : ''
      row.recent_standing_pct = row.standing_pct ?? ''
      row.recent_record_as_of = row.record_as_of ?? ''
      row.recent_record_kind = observed ? (row.record_as_of ? 'current' : 'completed') : (row.expansion === 'True' ? 'estimated' : 'unavailable')
      row.recent_record_season = observed ? (row.record_as_of ? row.season : previousSeason(row.season)) : ''
    }
  }
  const added = ['recent_win_pct', 'recent_standing_pct', 'recent_record_season', 'recent_record_as_of', 'recent_record_kind', 'recent_record_metric']
  return csvFormat(scores, [...new Set([...scores.columns, ...added])]) + '\n'
}
