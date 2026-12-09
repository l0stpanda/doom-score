// Complete the website's geographic registry without altering model/statistics exports.
import { csvFormat, csvParse } from 'd3-dsv'

export function addTeamLocations(registryText, locationsText, scoresText) {
  const base = csvParse(registryText)
  const scores = new Map(csvParse(scoresText).map((row) => [row.team_id, row]))
  const known = new Set(base.map((row) => row.team_id))
  if (known.size !== base.length) throw new Error('Duplicate team IDs in the geographic registry')
  const regions = new Set(base.map((row) => row.region_id).filter(Boolean))
  const seen = new Set()
  const result = [...base]
  for (const row of csvParse(locationsText)) {
    if (seen.has(row.team_id)) throw new Error(`Duplicate location: ${row.team_id}`)
    seen.add(row.team_id)
    const score = scores.get(row.team_id)
    if (!score || score.league !== row.league || score.team_name !== row.team_name || !['WNBA', 'PWHL'].includes(row.league)) {
      throw new Error(`Location does not match a scored WNBA/PWHL team: ${row.team_id}`)
    }
    // Existing registry rows win if a later upstream refresh adds these teams.
    if (known.has(row.team_id)) continue
    const lat = row.lat === '' ? NaN : Number(row.lat), lon = row.lon === '' ? NaN : Number(row.lon)
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180 || !regions.has(row.region_id) || !row.city || !row.monogram) {
      throw new Error(`Invalid coordinates or region: ${row.team_id}`)
    }
    result.push(Object.fromEntries(base.columns.map((column) => [column, row[column] ?? ''])))
    known.add(row.team_id)
  }
  for (const id of scores.keys()) {
    if (!known.has(id)) throw new Error(`Scored team has no geographic registry entry: ${id}`)
  }
  return csvFormat(result, base.columns) + '\n'
}
