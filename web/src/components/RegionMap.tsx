// Choropleth of regions.topo.json: each region filled by the band of its scored teams' mean score (selected leagues).
// Regions with fewer than MIN_TEAMS_FILL scored teams are hatched ("Too few teams"). Hover a region: tooltip + its teams
// light up elsewhere. Click: filter to that region (click again to clear). The story team's region is outlined; the
// hovered team is marked at its city. A note lists scored leagues that have no map rows yet.
import { MARK } from '../config'
import { geoConicConformal, geoPath } from 'd3-geo'
import type { Feature, Geometry, Polygon } from 'geojson'
import { useId, useMemo } from 'react'
import { feature } from 'topojson-client'
import type { GeometryCollection } from 'topojson-specification'
import { copy } from '../copy'
import { useWidth } from '../hooks'
import type { Team } from '../model'
import { leaguesOffMap, MIN_TEAMS_FILL, regionStats } from '../regions'
import { useStore } from '../store'
import { TeamMark, TeamMarkG } from './marks'

// the part of North America with teams (same crop as ADAM-DATA/map)
const CROP: Polygon = { type: 'Polygon', coordinates: [[[-127, 24], [-128, 56], [-60, 56], [-52, 47], [-66, 24], [-127, 24]]] }
type Props = { teams: Team[]; interactive?: boolean }

export function RegionMap({ teams, interactive = true }: Props) {
  const { model, sel, dispatch } = useStore()
  const [box, W] = useWidth<HTMLDivElement>(560)
  const H = Math.round(W * 0.62)
  const hatch = useId().replace(/:/g, '')
  const shapes = useMemo(() => {
    const topo = model.topo
    if (!topo) return null
    const get = (k: string) => topo.objects[k] as GeometryCollection | undefined
    const fc = (k: string) => {
      const o = get(k)
      return o ? (feature(topo, o) as unknown as { features: Feature<Geometry, Record<string, string>>[] }).features : []
    }
    return { regions: fc('regions'), lakes: fc('lakes'), context: fc('context') }
  }, [model.topo])
  if (!shapes) return null
  const proj = geoConicConformal().parallels([30, 52]).rotate([96, 0]).fitExtent([[8, 8], [W - 8, H - 8]], CROP)
  const path = geoPath(proj)
  const stats = regionStats(model, teams)
  const off = leaguesOffMap(model, teams)
  const your = sel.yourTeam ? model.byId.get(sel.yourTeam) : undefined
  const hoveredTeam = sel.hovered ? model.byId.get(sel.hovered) : undefined
  const hotRegion = sel.hoveredRegion ?? hoveredTeam?.regionId ?? null
  const tip = sel.hoveredRegion ? stats.get(sel.hoveredRegion) : undefined
  const tipShape = sel.hoveredRegion ? shapes.regions.find((f) => f.properties.region_id === sel.hoveredRegion) : undefined
  const tipAt = tipShape ? path.centroid(tipShape) : null
  const city = hoveredTeam && hoveredTeam.lat !== null && hoveredTeam.lon !== null ? proj([hoveredTeam.lon, hoveredTeam.lat]) : null

  return (
    <div className="region-map" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={copy.map.label}>
        <defs>
          <pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line y2="6" stroke="var(--muted-ink)" strokeWidth="1" />
          </pattern>
        </defs>
        <g className="map-context">
          {shapes.context.map((f, i) => <path key={i} d={path(f) ?? ''} />)}
        </g>
        {shapes.regions.map((f) => {
          const id = f.properties.region_id
          const r = stats.get(id)
          const few = !r || r.teams.length < MIN_TEAMS_FILL
          const fill = few ? `url(#${hatch})` : model.band(Math.round(r.mean!)).color
          const dim = sel.region !== null && sel.region !== id
          return (
            <path key={id} d={path(f) ?? ''} className={`region${hotRegion === id ? ' hot' : ''}`} fill={fill}
              style={{ opacity: dim ? 0.15 : 1 }}
              onMouseEnter={interactive ? () => dispatch({ type: 'hoverRegion', id }) : undefined}
              onMouseLeave={interactive ? () => dispatch({ type: 'hoverRegion', id: null }) : undefined}
              onClick={interactive ? () => dispatch({ type: 'region', id: sel.region === id ? null : id }) : undefined}>
              <title>{`${f.properties.name}: ${r && !few ? copy.map.average(r.mean!) : copy.map.tooFew}, ${copy.map.teams(r?.teams.length ?? 0)}`}</title>
            </path>
          )
        })}
        <g className="map-lakes">
          {shapes.lakes.map((f, i) => <path key={i} d={path(f) ?? ''} />)}
        </g>
        {your?.regionId && (
          <path className="your-region" d={path(shapes.regions.find((f) => f.properties.region_id === your.regionId)!) ?? ''} />
        )}
        {city && hoveredTeam && (
          <g transform={`translate(${city[0]} ${city[1]})`} pointerEvents="none">
            <TeamMarkG team={hoveredTeam} size={MARK.chart} />
          </g>
        )}
      </svg>
      {tip && tipAt && (
        <div className="tooltip" role="status" style={{ left: tipAt[0], top: tipAt[1] }}>
          <strong>{tip.name}</strong>
          <br />
          {tip.teams.length < MIN_TEAMS_FILL ? copy.map.tooFew : copy.map.average(tip.mean!)} · {copy.map.teams(tip.teams.length)}
          <span className="tip-marks">
            {tip.teams.map((t) => <TeamMark key={t.id} team={t} size={MARK.chart} />)}
          </span>
        </div>
      )}
      {sel.hoveredRegion && !tip && <div className="tooltip" role="status" style={{ left: 8, top: 8 }}>{copy.map.tooFew}</div>}
      <p className="note">
        {sel.region && <>{copy.map.filtered(model.regionName(sel.region))} · </>}
        {your?.regionId && <>{copy.map.yourRegion} · </>}
        {off.length > 0 && copy.map.offMap(off)}
      </p>
    </div>
  )
}
