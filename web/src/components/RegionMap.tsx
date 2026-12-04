// Doom map in the style of ADAM-DATA/map (the Doom Map): a smoothed heat surface of the teams' outlooks on the
// blue -> amber -> red palette, fading to grey where no teams are near, with region outlines and a dot per team city.
// Regions stay interactive: hover for the region's average and teams; click to filter (click again to clear).
// The story team's region is outlined; a hovered team (any view) shows its logo at its city.
import { geoConicConformal, geoPath } from 'd3-geo'
import type { Feature, Geometry, Polygon } from 'geojson'
import { useEffect, useMemo, useRef } from 'react'
import { feature } from 'topojson-client'
import type { GeometryCollection } from 'topojson-specification'
import { MARK } from '../config'
import { copy } from '../copy'
import { HEAT, colorTable, paintHeat, zOfScore } from '../heat'
import { useTheme, useWidth } from '../hooks'
import type { Team } from '../model'
import { leaguesOffMap, MIN_TEAMS_FILL, regionStats } from '../regions'
import { useStore } from '../store'
import { TeamMark, TeamMarkG } from './marks'

// the part of North America with teams (same crop as ADAM-DATA/map)
const CROP: Polygon = { type: 'Polygon', coordinates: [[[-127, 24], [-128, 56], [-60, 56], [-52, 47], [-66, 24], [-127, 24]]] }
type Shape = Feature<Geometry, Record<string, string>>
type Props = { teams: Team[]; interactive?: boolean }
const tables = new Map<string, Uint8ClampedArray>()
const tableFor = (grey: string) => tables.get(grey) ?? tables.set(grey, colorTable(grey)).get(grey)!

export function RegionMap({ teams, interactive = true }: Props) {
  const { model, sel, dispatch } = useStore()
  const [box, W] = useWidth<HTMLDivElement>(560)
  const theme = useTheme()
  const H = Math.round(W * 0.62)
  const canvas = useRef<HTMLCanvasElement>(null)
  const shapes = useMemo(() => {
    const topo = model.topo
    if (!topo) return null
    const fc = (k: string): Shape[] => {
      const o = topo.objects[k] as GeometryCollection | undefined
      return o ? (feature(topo, o) as unknown as { features: Shape[] }).features : []
    }
    return { regions: fc('regions'), lakes: fc('lakes'), context: fc('context') }
  }, [model.topo])
  const proj = useMemo(() => geoConicConformal().parallels([30, 52]).rotate([96, 0]).fitExtent([[8, 8], [W - 8, H - 8]], CROP), [W, H])
  const placed = useMemo(
    () => teams.filter((t) => t.lat !== null && t.lon !== null && model.score(t) !== null),
    [teams, model],
  )

  // heat surface on a canvas under the SVG, masked to the regions (land with teams)
  useEffect(() => {
    const cv = canvas.current
    const ctx = cv?.getContext?.('2d')
    if (!cv || !ctx || !shapes) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const cw = Math.round(W * dpr)
    const ch = Math.round(H * dpr)
    cv.width = cw
    cv.height = ch
    const off = document.createElement('canvas')
    off.width = cw
    off.height = ch
    const g = off.getContext('2d')
    let mask: Uint8ClampedArray | null = null
    if (g) {
      g.scale(dpr, dpr)
      g.fillStyle = '#000'
      g.strokeStyle = '#000'
      g.lineWidth = 1.5
      g.lineJoin = 'round'
      const land = geoPath(proj, g)
      g.beginPath()
      for (const f of shapes.regions) land(f)
      g.fill()
      g.stroke()
      const d = g.getImageData(0, 0, cw, ch).data
      mask = new Uint8ClampedArray(cw * ch)
      for (let i = 0; i < mask.length; i++) mask[i] = d[i * 4 + 3]
    }
    const heatTeams = placed.map((t) => ({ lat: t.lat!, lon: t.lon!, z: zOfScore(model.score(t)!) }))
    const grey = theme === 'light' ? HEAT.grey.light : HEAT.grey.dark
    paintHeat(ctx, cw, ch, (p) => proj.invert!([p[0] / dpr, p[1] / dpr]), heatTeams, tableFor(grey), mask, Math.round(3 * dpr))
  }, [W, H, proj, shapes, placed, model, theme])

  if (!shapes) return null
  const path = geoPath(proj)
  const stats = regionStats(model, teams)
  const off = leaguesOffMap(model, teams)
  const your = sel.yourTeam ? model.byId.get(sel.yourTeam) : undefined
  const hoveredTeam = sel.hovered ? model.byId.get(sel.hovered) : undefined
  const hotRegion = sel.hoveredRegion ?? hoveredTeam?.regionId ?? null
  const tip = sel.hoveredRegion ? stats.get(sel.hoveredRegion) : undefined
  const tipShape = sel.hoveredRegion ? shapes.regions.find((f) => f.properties.region_id === sel.hoveredRegion) : undefined
  const tipAt = tipShape ? path.centroid(tipShape) : null
  const at = (t: Team) => proj([t.lon!, t.lat!])
  const city = hoveredTeam && hoveredTeam.lat !== null && hoveredTeam.lon !== null ? at(hoveredTeam) : null
  const regionPath = (id: string) => path(shapes.regions.find((f) => f.properties.region_id === id)!) ?? ''
  const stops = HEAT.lut.filter((_, i) => i % 15 === 0 || i === 255).map((c, i, a) => `${c} ${((i / (a.length - 1)) * 100).toFixed(1)}%`)

  return (
    <div className="region-map" ref={box}>
      <div className="map-frame" style={{ width: W, height: H }}>
        <svg className="map-under" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
          <rect width={W} height={H} className="map-water" />
          <g className="map-context">
            {shapes.context.map((f, i) => <path key={i} d={path(f) ?? ''} />)}
          </g>
        </svg>
        <canvas ref={canvas} className="map-heat" style={{ width: W, height: H }} aria-hidden="true" />
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={copy.map.label}>
          <g className="map-lakes">
            {shapes.lakes.map((f, i) => <path key={i} d={path(f) ?? ''} />)}
          </g>
          {shapes.regions.map((f) => {
            const id = f.properties.region_id
            const r = stats.get(id)
            const few = !r || r.teams.length < MIN_TEAMS_FILL
            return (
              <path key={id} d={path(f) ?? ''} className={`region${hotRegion === id ? ' hot' : ''}`}
                fill={sel.region !== null && sel.region !== id ? 'var(--map-dim)' : 'transparent'}
                onMouseEnter={interactive ? () => dispatch({ type: 'hoverRegion', id }) : undefined}
                onMouseLeave={interactive ? () => dispatch({ type: 'hoverRegion', id: null }) : undefined}
                onClick={interactive ? () => dispatch({ type: 'region', id: sel.region === id ? null : id }) : undefined}>
                <title>{`${f.properties.name}: ${r && !few ? copy.map.average(r.mean!) : copy.map.tooFew}, ${copy.map.teams(r?.teams.length ?? 0)}`}</title>
              </path>
            )
          })}
          {your?.regionId && <path className="your-region" d={regionPath(your.regionId)} />}
          <g className="map-cities" pointerEvents="none">
            {placed.map((t) => {
              const p = at(t)
              return p ? <circle key={t.id} cx={p[0]} cy={p[1]} r={2.2} /> : null
            })}
          </g>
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
        {sel.hoveredRegion && !tip && tipAt && (
          <div className="tooltip" role="status" style={{ left: tipAt[0], top: tipAt[1] }}>
            <strong>{model.regionName(sel.hoveredRegion)}</strong>
            <br />
            {copy.map.noTeams}
          </div>
        )}
      </div>
      <div className="map-legend">
        <div className="ends"><span>{copy.map.bright}</span><span>{copy.map.doomed}</span></div>
        <span className="ramp" style={{ background: `linear-gradient(90deg, ${stops.join(', ')})` }} />
        <span className="sw"><span className="grey" style={{ background: theme === 'light' ? HEAT.grey.light : HEAT.grey.dark }} />{copy.map.noneNearby}</span>
      </div>
      <p className="note">
        {sel.region && <>{copy.map.filtered(model.regionName(sel.region))} · </>}
        {your?.regionId && <>{copy.map.yourRegion} · </>}
        {off.length > 0 && copy.map.offMap(off)}
      </p>
    </div>
  )
}
