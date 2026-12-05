// Map mode's base layer, in the style of ADAM-DATA/map (the Doom Map): a smoothed heat surface of the visible teams'
// outlooks on the blue -> amber -> red palette, grey where no teams are near, region outlines on top.
// The whole map shows only the surface and the regions; click a region to zoom in (its teams appear in the mark
// layer, Arena). Zooming is a camera: during the move the drawn layers are scaled with a CSS transform that follows
// exactly the path the marks take; when it settles, they are redrawn sharp at the new camera.
import { geoPath, type GeoPath } from 'd3-geo'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { MARK } from '../config'
import { copy } from '../copy'
import { HEAT, zOfScore } from '../heat'
import { paintInWorker } from '../heatJob'
import { useTheme } from '../hooks'
import { cameraKey, mapProjection, type Camera, type Layout } from '../layout'
import type { Team } from '../model'
import { mapShapes, MIN_TEAMS_FILL, regionStats } from '../regions'
import { useStore } from '../store'
import { TeamMark } from './marks'

// painted surfaces, so zooming back out (or into a region seen before) needs no repaint
const painted = new Map<string, ImageData>()
const remember = (k: string, img: ImageData) => {
  painted.delete(k)
  painted.set(k, img)
  if (painted.size > 8) painted.delete(painted.keys().next().value!)
}

// drawn outlines per camera, for the same reason
const drawnShapes = new Map<string, { path: GeoPath; context: string[]; lakes: string[]; regions: Map<string, string> }>()

export const ZOOM_MS = 500
const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)' // the marks' easing (index.css .mark-btn), so layers and marks move as one

/** The CSS transform that takes a layer drawn at camera `from` to where camera `to` puts it. */
function relative(to: Camera, from: Camera): string {
  const k = to.k / from.k
  return `translate(${to.x - k * from.x}px, ${to.y - k * from.y}px) scale(${k})`
}

interface Props {
  W: number
  H: number
  layout: Layout
  rowHeight: number
  cam: Camera // where the camera is going (or is); keep the object stable while it does not change
  animate: boolean // the camera is moving: scale the drawn layers, redraw when it settles
  teams: Team[] // visible teams (league filter applied)
  active: boolean // map mode is on (regions take the pointer only then)
  showRow: boolean // a team in the "location not added yet" row is on show
}

export function MapBase({ W, H, layout, rowHeight, cam, animate, teams, active, showRow }: Props) {
  const { model, sel, dispatch } = useStore()
  const theme = useTheme()
  const canvas = useRef<HTMLCanvasElement>(null)
  const shapes = mapShapes(model.topo)

  // the camera the vectors are drawn at catches up when the move ends
  const [drawn, setDrawn] = useState<Camera>(cam)
  if (!animate && cameraKey(drawn) !== cameraKey(cam)) setDrawn(cam)
  // the camera the heat on the canvas was painted at (null = nothing painted yet)
  const [heatCam, setHeatCam] = useState<Camera | null>(null)

  const proj = useMemo(() => mapProjection(W, H, rowHeight, drawn), [W, H, rowHeight, drawn])
  const heatTeams = useMemo(
    () =>
      teams
        .filter((t) => t.lat !== null && t.lon !== null && model.score(t) !== null)
        .map((t) => ({ lat: t.lat!, lon: t.lon!, z: zOfScore(model.score(t)!), id: t.id })),
    [teams, model],
  )

  // heat surface on a canvas, masked to the regions (land with teams); painted once the camera is still
  useEffect(() => {
    const cv = canvas.current
    const ctx = cv?.getContext?.('2d')
    if (animate || !cv || !ctx || !shapes || W < 10 || H < 10) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const cw = Math.round(W * dpr)
    const ch = Math.round(H * dpr)
    const at = mapProjection(W, H, rowHeight, cam)
    const key = `${cw}x${ch}|${rowHeight}|${cameraKey(cam)}|${theme}|${heatTeams.map((t) => t.id).join()}`
    const show = (img: ImageData) => {
      cv.width = cw
      cv.height = ch
      ctx.putImageData(img, 0, 0)
      setHeatCam(cam)
    }
    const hit = painted.get(key)
    if (hit) {
      show(hit)
      return
    }
    const paint = () => {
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
        const land = geoPath(at, g)
        g.beginPath()
        for (const f of shapes.regions) land(f)
        g.fill()
        g.stroke()
        const d = g.getImageData(0, 0, cw, ch).data
        mask = new Uint8ClampedArray(cw * ch)
        for (let i = 0; i < mask.length; i++) mask[i] = d[i * 4 + 3]
      }
      const grey = theme === 'light' ? HEAT.grey.light : HEAT.grey.dark
      // the surface itself is computed in a worker; a newer camera, size or team set makes this result stale
      paintInWorker({ W, H, rowHeight, cam, dpr, cw, ch, teams: heatTeams, mask, grey, step: Math.round(6 * dpr) }).then((px) => {
        if (stale) return
        const img = new ImageData(new Uint8ClampedArray(px.buffer as ArrayBuffer), cw, ch)
        remember(key, img)
        show(img)
      })
    }
    // start when the browser is idle; a newer camera, size or team set cancels a pending paint
    let stale = false
    const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 50))
    const cancel = window.cancelIdleCallback ?? window.clearTimeout
    const job = idle(paint, { timeout: 200 })
    return () => {
      stale = true
      cancel(job)
    }
  }, [W, H, rowHeight, cam, animate, shapes, heatTeams, theme])

  // the drawn shapes, recomputed only when the drawn camera or the stage changes (not on hover); kept per camera
  const d = useMemo(() => {
    if (!shapes) return null
    const key = `${W}x${H}|${rowHeight}|${cameraKey(drawn)}`
    const hit = drawnShapes.get(key)
    if (hit) return hit
    const path = geoPath(proj)
    const out = {
      path,
      context: shapes.context.map((f) => path(f) ?? ''),
      lakes: shapes.lakes.map((f) => path(f) ?? ''),
      regions: new Map(shapes.regions.map((f) => [f.properties.region_id, path(f) ?? ''])),
    }
    drawnShapes.set(key, out)
    if (drawnShapes.size > 8) drawnShapes.delete(drawnShapes.keys().next().value!)
    return out
  }, [proj, shapes, W, H, rowHeight, drawn])

  if (!shapes || !d) return null
  const path = d.path
  const stats = regionStats(model, teams)
  const you = sel.yourTeam ? model.byId.get(sel.yourTeam) : undefined
  const zoomed = sel.region
  const tip = sel.hoveredRegion && sel.hoveredRegion !== zoomed && !animate ? stats.get(sel.hoveredRegion) : undefined
  const tipShape = tip ? shapes.regions.find((f) => f.properties.region_id === tip.id) : undefined
  const tipAt = tipShape ? path.centroid(tipShape) : null
  const hoveredTeam = sel.hovered ? model.byId.get(sel.hovered) : undefined
  const hotRegion = sel.hoveredRegion ?? hoveredTeam?.regionId ?? null
  const regionPath = (id: string) => d.regions.get(id) ?? ''
  const stops = HEAT.lut.filter((_, i) => i % 15 === 0 || i === 255).map((c, i, a) => `${c} ${((i / (a.length - 1)) * 100).toFixed(1)}%`)
  const grey = theme === 'light' ? HEAT.grey.light : HEAT.grey.dark
  const moving = animate ? `transform ${ZOOM_MS}ms ${EASE}` : 'none'
  const move: CSSProperties = { transform: relative(cam, drawn), transition: moving }
  const heatMove: CSSProperties = heatCam ? { transform: relative(cam, heatCam), transition: moving } : { opacity: 0 }
  const zoomTo = (id: string) => {
    if (id !== zoomed) dispatch({ type: 'region', id })
  }
  const label = (id: string, name: string) => {
    const r = stats.get(id)
    const few = !r || r.teams.length < MIN_TEAMS_FILL
    return `${name}: ${r && !few ? copy.map.average(r.mean!) : copy.map.tooFew}, ${copy.map.teams(r?.teams.length ?? 0)}`
  }

  return (
    <div className="map-base">
      <div className="map-world" style={move}>
        <svg className="layer-early" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
          <g className="map-context">
            {d.context.map((p, i) => <path key={i} d={p} />)}
          </g>
        </svg>
      </div>
      <div className="map-world" style={heatMove}>
        <canvas ref={canvas} className="map-heat layer-late" style={{ width: W, height: H }} aria-hidden="true" />
      </div>
      <div className="map-world" style={move}>
        <svg className="layer-late" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={copy.map.label}>
          <g className="map-lakes">
            {d.lakes.map((p, i) => <path key={i} d={p} />)}
          </g>
          {shapes.regions.map((f) => {
            const id = f.properties.region_id
            const cls = `region${hotRegion === id ? ' hot' : ''}${zoomed === id ? ' focus' : ''}`
            return (
              <path key={id} d={regionPath(id)} className={cls}
                fill={zoomed !== null && zoomed !== id ? 'var(--map-dim)' : 'transparent'}
                pointerEvents={active ? undefined : 'none'}
                role="button" tabIndex={active && zoomed !== id ? 0 : -1}
                aria-label={copy.map.zoomIn(label(id, f.properties.name))}
                onMouseEnter={() => dispatch({ type: 'hoverRegion', id })}
                onMouseLeave={() => dispatch({ type: 'hoverRegion', id: null })}
                onFocus={() => dispatch({ type: 'hoverRegion', id })}
                onBlur={() => dispatch({ type: 'hoverRegion', id: null })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    zoomTo(id)
                  }
                }}
                onClick={() => zoomTo(id)}>
                <title>{label(id, f.properties.name)}</title>
              </path>
            )
          })}
          {you?.regionId && <path className="your-region" d={regionPath(you.regionId)} />}
        </svg>
      </div>
      {showRow && layout.row && <span className="map-row-label layer-late" style={{ top: layout.row.top - 4 }}>{copy.rows[layout.row.label]}</span>}
      {active && (
        <nav className="map-crumb layer-late" aria-label={copy.map.allRegions}>
          {zoomed ? (
            <>
              <button type="button" className="crumb-back" aria-label={copy.map.zoomOut} onClick={() => dispatch({ type: 'region', id: null })}>
                ← {copy.map.allRegions}
              </button>
              <span aria-hidden="true">›</span>
              <strong>{model.regionName(zoomed)}</strong>
            </>
          ) : (
            <span className="muted">{copy.map.clickRegion}</span>
          )}
        </nav>
      )}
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
