// Map mode's base layer, in the style of ADAM-DATA/map (the Doom Map): a smoothed heat surface of the visible teams'
// outlooks on the blue -> amber -> red palette, grey where no teams are near, region outlines on top.
// Regions are interactive: hover for the region's average and teams; click to filter (carries over to the chart).
// The team marks themselves live in the shared mark layer (Arena).
import { geoPath, type GeoProjection } from 'd3-geo'
import type { Feature, Geometry } from 'geojson'
import { useEffect, useMemo, useRef } from 'react'
import { feature } from 'topojson-client'
import type { GeometryCollection } from 'topojson-specification'
import { MARK } from '../config'
import { copy } from '../copy'
import { HEAT, colorTable, paintHeat, zOfScore } from '../heat'
import { useTheme } from '../hooks'
import type { Layout } from '../layout'
import type { Team } from '../model'
import { MIN_TEAMS_FILL, regionStats } from '../regions'
import { useStore } from '../store'
import { TeamMark } from './marks'

type Shape = Feature<Geometry, Record<string, string>>
const tables = new Map<string, Uint8ClampedArray>()
const tableFor = (grey: string) => tables.get(grey) ?? tables.set(grey, colorTable(grey)).get(grey)!

interface Props {
  W: number
  H: number
  layout: Layout & { proj: GeoProjection }
  teams: Team[] // visible teams (league filter applied)
  active: boolean // map mode is on (regions take the pointer only then)
}

export function MapBase({ W, H, layout, teams, active }: Props) {
  const { model, sel, dispatch } = useStore()
  const theme = useTheme()
  const canvas = useRef<HTMLCanvasElement>(null)
  const { proj } = layout
  const shapes = useMemo(() => {
    const topo = model.topo
    if (!topo) return null
    const fc = (k: string): Shape[] => {
      const o = topo.objects[k] as GeometryCollection | undefined
      return o ? (feature(topo, o) as unknown as { features: Shape[] }).features : []
    }
    return { regions: fc('regions'), lakes: fc('lakes'), context: fc('context') }
  }, [model.topo])
  const heatTeams = useMemo(
    () =>
      teams
        .filter((t) => t.lat !== null && t.lon !== null && model.score(t) !== null)
        .map((t) => ({ lat: t.lat!, lon: t.lon!, z: zOfScore(model.score(t)!) })),
    [teams, model],
  )

  // heat surface on a canvas, masked to the regions (land with teams)
  useEffect(() => {
    const cv = canvas.current
    const ctx = cv?.getContext?.('2d')
    if (!cv || !ctx || !shapes || W < 10 || H < 10) return
    function paint(cv: HTMLCanvasElement, ctx: CanvasRenderingContext2D, regions: Shape[]) {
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
        for (const f of regions) land(f)
        g.fill()
        g.stroke()
        const d = g.getImageData(0, 0, cw, ch).data
        mask = new Uint8ClampedArray(cw * ch)
        for (let i = 0; i < mask.length; i++) mask[i] = d[i * 4 + 3]
      }
      const grey = theme === 'light' ? HEAT.grey.light : HEAT.grey.dark
      paintHeat(ctx, cw, ch, (p) => proj.invert!([p[0] / dpr, p[1] / dpr]), heatTeams, tableFor(grey), mask, Math.round(6 * dpr))
    }
    // paint when the browser is idle; a newer size or team set cancels a pending paint
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 50))
    const cancel = window.cancelIdleCallback ?? window.clearTimeout
    const job = idle(() => paint(cv, ctx, shapes.regions), { timeout: 400 })
    return () => cancel(job)
  }, [W, H, proj, shapes, heatTeams, theme])

  if (!shapes) return null
  const path = geoPath(proj)
  const stats = regionStats(model, teams)
  const you = sel.yourTeam ? model.byId.get(sel.yourTeam) : undefined
  const tip = sel.hoveredRegion ? stats.get(sel.hoveredRegion) : undefined
  const tipShape = sel.hoveredRegion ? shapes.regions.find((f) => f.properties.region_id === sel.hoveredRegion) : undefined
  const tipAt = tipShape ? path.centroid(tipShape) : null
  const hoveredTeam = sel.hovered ? model.byId.get(sel.hovered) : undefined
  const hotRegion = sel.hoveredRegion ?? hoveredTeam?.regionId ?? null
  const regionPath = (id: string) => path(shapes.regions.find((f) => f.properties.region_id === id)!) ?? ''
  const stops = HEAT.lut.filter((_, i) => i % 15 === 0 || i === 255).map((c, i, a) => `${c} ${((i / (a.length - 1)) * 100).toFixed(1)}%`)
  const grey = theme === 'light' ? HEAT.grey.light : HEAT.grey.dark

  return (
    <div className="map-base">
      <svg className="layer-early" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
        <rect width={W} height={H} className="map-water" />
        <g className="map-context">
          {shapes.context.map((f, i) => <path key={i} d={path(f) ?? ''} />)}
        </g>
      </svg>
      <canvas ref={canvas} className="map-heat layer-late" style={{ width: W, height: H }} aria-hidden="true" />
      <svg className="layer-late" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={copy.map.label}>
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
              pointerEvents={active ? undefined : 'none'}
              onMouseEnter={() => dispatch({ type: 'hoverRegion', id })}
              onMouseLeave={() => dispatch({ type: 'hoverRegion', id: null })}
              onClick={() => dispatch({ type: 'region', id: sel.region === id ? null : id })}>
              <title>{`${f.properties.name}: ${r && !few ? copy.map.average(r.mean!) : copy.map.tooFew}, ${copy.map.teams(r?.teams.length ?? 0)}`}</title>
            </path>
          )
        })}
        {you?.regionId && <path className="your-region" d={regionPath(you.regionId)} />}
        {layout.row && <text x={16} y={layout.row.top + 10} className="row-label">{copy.rows[layout.row.label]}</text>}
      </svg>
      {active && tip && tipAt && (
        <div className="tooltip" role="status" style={{ left: tipAt[0], top: tipAt[1] }}>
          <strong>{tip.name}</strong>
          <br />
          {tip.teams.length < MIN_TEAMS_FILL ? copy.map.tooFew : copy.map.average(tip.mean!)} · {copy.map.teams(tip.teams.length)}
          <span className="tip-marks">
            {tip.teams.map((t) => <TeamMark key={t.id} team={t} size={MARK.chart} />)}
          </span>
        </div>
      )}
      <div className="map-legend layer-late">
        <div className="ends"><span>{copy.map.bright}</span><span>{copy.map.doomed}</span></div>
        <span className="ramp" style={{ background: `linear-gradient(90deg, ${stops.join(', ')})` }} />
        <span className="sw"><span className="grey" style={{ background: grey }} />{copy.map.noneNearby}</span>
      </div>
    </div>
  )
}
