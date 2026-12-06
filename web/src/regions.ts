// Region statistics for the map and its headline. Computed from the data; nothing here names a region or league.
import type { Feature, Geometry } from 'geojson'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import type { Model, Team } from './model'

export type Shape = Feature<Geometry, Record<string, string>>
export interface MapShapes {
  regions: Shape[]
  lakes: Shape[]
  context: Shape[]
}

const shapeCache = new WeakMap<Topology, MapShapes>()
/** The map's region, lake and context shapes from the topology (computed once per topology). */
export function mapShapes(topo: Topology | null): MapShapes | null {
  if (!topo) return null
  const hit = shapeCache.get(topo)
  if (hit) return hit
  const fc = (k: string): Shape[] => {
    const o = topo.objects[k] as GeometryCollection | undefined
    return o ? (feature(topo, o) as unknown as { features: Shape[] }).features : []
  }
  const out = { regions: fc('regions'), lakes: fc('lakes'), context: fc('context') }
  shapeCache.set(topo, out)
  return out
}

export interface RegionStat {
  id: string
  name: string
  teams: Team[] // scored teams in this region
  mean: number | null // null when no scored team
}

/** Mean score of the scored teams in each region (teams without a region are skipped). */
export function regionStats(model: Model, teams: Team[]): Map<string, RegionStat> {
  const out = new Map<string, RegionStat>()
  for (const t of teams) {
    const s = model.score(t)
    if (!t.regionId || s === null) continue
    const r = out.get(t.regionId) ?? { id: t.regionId, name: model.regionName(t.regionId), teams: [], mean: null }
    r.teams.push(t)
    out.set(t.regionId, r)
  }
  for (const r of out.values()) r.mean = r.teams.reduce((a, t) => a + model.score(t)!, 0) / r.teams.length
  return out
}

/** Regions with fewer scored teams than this are hatched ("Too few teams"). */
export const MIN_TEAMS_FILL = 2

