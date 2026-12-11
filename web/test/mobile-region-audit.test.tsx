import { readFileSync } from 'node:fs'
import { geoPath } from 'd3-geo'
import { expect, it } from 'vitest'
import { parseDataset } from '../src/data'
import { mapLayout, mapRowHeight, regionCamera } from '../src/layout'
import { makeModel } from '../src/model'
import { mapShapes } from '../src/regions'

it('keeps every region and its unfiltered team markers in view on mobile', () => {
  const built = process.env.MAP_AUDIT_BUILT_DATA === '1'
  const read = (name: string) => readFileSync(new URL((built ? '../public/data/' : './fixtures/') + name, import.meta.url), 'utf8')
  const data = parseDataset({
    scores: read(built ? 'doom_scores_all_leagues.csv' : 'scores_real.csv'),
    teams: read('teams_current.csv'),
    topo: read('regions.topo.json'),
  })
  const model = makeModel(data, '1yr')
  const regions = mapShapes(data.topo)!.regions
  const issues: string[] = []
  for (const region of regions) {
    const regionTeams = model.teams.filter((team) => team.regionId === region.properties.region_id)
    const teams = regionTeams.filter((team) => team.lat !== null && team.lon !== null)
    const ids = new Set(teams.map((team) => team.id))
    for (const [width, height, inset] of [[390, 539, 0], [390, 539, 220], [390, 539, 339], [320, 420, 220]]) {
      const row = mapRowHeight(regionTeams, width, 40)
      const camera = regionCamera(width, height, row, teams, region, inset)
      const layout = mapLayout(regionTeams, width, height, 44, camera, 40, true, inset, ids)
      const [[left, top], [right, bottom]] = geoPath(layout.proj).bounds(region)
      const limit = height - inset - row
      const label = region.properties.name + ' ' + width + 'px/' + inset
      if (left < 10 || top < 10 || right > width - 10 || bottom > limit - 10) issues.push(label + ' outline')
      for (const [index, team] of teams.entries()) {
        const point = layout.pos.get(team.id)!
        if (point.x < 30 || point.x > width - 30 || point.y < 30 || point.y > limit - 30) issues.push(label + ' ' + team.name + ' clipped')
        for (const other of teams.slice(index + 1)) {
          const second = layout.pos.get(other.id)!
          if (Math.hypot(point.x - second.x, point.y - second.y) < 51.9) issues.push(label + ' ' + team.name + ' overlaps ' + other.name)
        }
      }
    }
  }
  expect(regions.length).toBeGreaterThan(20)
  expect(issues).toEqual([])
})
