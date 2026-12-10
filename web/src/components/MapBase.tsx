// Map mode's base layer, in the style of ADAM-DATA/map (the Doom Map): a smoothed heat surface of the visible teams'
// outlooks on the blue -> amber -> red palette, grey where no teams are near, region outlines on top.
// The whole map shows only the surface and the regions; click a region to zoom in (its teams appear in the mark
// layer, Arena). The map has a camera: the outlines are drawn once and moved with an SVG transform (strokes keep their
// width), and the heat is drawn from painted images, so every frame of a zoom is sharp and whole.
// Paints happen in a worker (heatJob.ts) and are kept per camera.
import { geoPath } from 'd3-geo'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { MARK } from '../config'
import { copy } from '../copy'
import { HEAT, zOfScore } from '../heat'
import { paintInWorker } from '../heatJob'
import { useTheme } from '../hooks'
import { cameraKey, lerpCamera, mapProjection, WHOLE_MAP, type Camera, type Layout } from '../layout'
import type { Team } from '../model'
import { mapShapes, MIN_TEAMS_FILL, regionStats } from '../regions'
import { useStore } from '../store'
import { ease, ZOOM_MS } from '../transition'
import { TeamMark } from './marks'

export { ZOOM_MS }
const PAINT_DELAY_MS = 120
const HEAT_SCALE = 0.5

interface Painted {
  cam: Camera
  img: CanvasImageSource
}
// painted surfaces by (size, row, teams, theme) and then camera, so revisiting a zoom needs no repaint
const painted = new Map<string, Map<string, Painted>>()
const keep = (set: string, p: Painted) => {
  const m = painted.get(set) ?? painted.set(set, new Map()).get(set)!
  m.delete(cameraKey(p.cam))
  m.set(cameraKey(p.cam), p)
  if (m.size > 8) {
    const first = [...m.keys()].find((k) => k !== cameraKey(WHOLE_MAP))
    if (first) m.delete(first)
  }
}

interface Props {
  W: number
  H: number
  layout: Layout
  rowHeight: number
  cam: Camera // where the camera should be; keep the object stable while it does not change
  animate: boolean // glide to `cam` (a click or Esc); otherwise jump
  teams: Team[] // visible teams (league filter applied)
  active: boolean // map mode is on (regions take the pointer only then)
  showRow: boolean // a team in the "location not added yet" row is on show
}

const transformOf = (c: Camera) => `translate(${c.x} ${c.y}) scale(${c.k})`

export function MapBase({ W, H, layout, rowHeight, cam, animate, teams, active, showRow }: Props) {
  const { model, sel, dispatch } = useStore()
  const theme = useTheme()
  const canvas = useRef<HTMLCanvasElement>(null)
  const gBelow = useRef<SVGGElement>(null)
  const gAbove = useRef<SVGGElement>(null)
  const gDots = useRef<SVGGElement>(null)
  const shapes = mapShapes(model.topo)
  const live = useRef<Camera>(cam)
  const [settled, setSettled] = useState<Camera>(cam) // where the camera came to rest (tooltips, paints)

  // the outlines at the whole-map projection; the camera moves them
  const base = useMemo(() => mapProjection(W, H, rowHeight), [W, H, rowHeight])
  const d = useMemo(() => {
    if (!shapes) return null
    const path = geoPath(base)
    return {
      path,
      context: shapes.context.map((f) => path(f) ?? ''),
      lakes: shapes.lakes.map((f) => path(f) ?? ''),
      regions: new Map(shapes.regions.map((f) => [f.properties.region_id, path(f) ?? ''])),
    }
  }, [base, shapes])

  // a small white dot at every visible team's real spot, at every zoom (moved by the camera, kept the same size)
  const dots = useMemo(
    () =>
      teams.flatMap((t) => {
        const p = t.lat !== null && t.lon !== null ? base([t.lon, t.lat]) : null
        return p ? [{ id: t.id, x: p[0], y: p[1] }] : []
      }),
    [teams, base],
  )
  const dotAt = (c: Camera, x: number, y: number) => `translate(${c.x + c.k * x} ${c.y + c.k * y})`

  const heatTeams = useMemo(
    () =>
      teams
        .filter((t) => t.lat !== null && t.lon !== null && model.score(t) !== null)
        .map((t) => ({ lat: t.lat!, lon: t.lon!, z: zOfScore(model.score(t)!), id: t.id })),
    [teams, model],
  )
  // the surface is a smooth blur, so it is painted at half the screen's resolution and drawn scaled up
  const dpr = typeof window === 'undefined' ? 0.5 : Math.min(2, window.devicePixelRatio || 1) * HEAT_SCALE
  const cw = Math.round(W * dpr)
  const ch = Math.round(H * dpr)
  const set = `${cw}x${ch}|${rowHeight}|${theme}|${heatTeams.map((t) => t.id).join()}`

  // draw the camera: move the outlines, and draw the heat from the paints that cover it best
  const draw = useRef<(c: Camera) => void>(() => {})
  useLayoutEffect(() => {
    draw.current = (c: Camera) => {
      live.current = c
      const t = transformOf(c)
      gBelow.current?.setAttribute('transform', t)
      gAbove.current?.setAttribute('transform', t)
      const g = gDots.current
      if (g) for (const el of g.children) el.setAttribute('transform', dotAt(c, Number(el.getAttribute('data-x')), Number(el.getAttribute('data-y'))))
      const cv = canvas.current
      const ctx = cv?.getContext?.('2d')
      if (!cv || !ctx) return
      if (cv.width !== cw || cv.height !== ch) {
        cv.width = cw
        cv.height = ch
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, cw, ch)
      ctx.imageSmoothingQuality = 'high'
      const m = painted.get(set)
      if (!m) return
      // the whole map underneath (it covers any camera), then the paints nearest in zoom, the nearest on top
      const whole = m.get(cameraKey(WHOLE_MAP))
      const rest = [...m.values()]
        .filter((p) => p !== whole)
        .sort((a, b) => Math.abs(Math.log(b.cam.k / c.k)) - Math.abs(Math.log(a.cam.k / c.k)))
      for (const p of whole ? [whole, ...rest] : rest) {
        const f = c.k / p.cam.k
        ctx.setTransform(f, 0, 0, f, dpr * (c.x - f * p.cam.x), dpr * (c.y - f * p.cam.y))
        ctx.drawImage(p.img, 0, 0)
      }
    }
    draw.current(live.current) // the stage or the outlines changed: same camera, drawn again
  }, [set, cw, ch, dpr, d, dots])

  // glide (or jump) to the camera asked for
  const camKey = cameraKey(cam)
  useLayoutEffect(() => {
    const from = live.current
    if (!animate || cameraKey(from) === camKey) {
      draw.current(cam)
      setSettled(cam)
      return
    }
    let raf = 0
    const t0 = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ZOOM_MS)
      draw.current(lerpCamera(from, cam, ease(t)))
      if (t < 1) raf = requestAnimationFrame(step)
      else setSettled(cam)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [camKey, animate]) // eslint-disable-line react-hooks/exhaustive-deps

  // paint the whole map, and the camera once it settles, in the worker
  useEffect(() => {
    if (!shapes || W < 10 || H < 10 || !canvas.current?.getContext?.('2d')) return
    let stale = false
    const grey = theme === 'light' ? HEAT.grey.light : HEAT.grey.dark
    const need = [WHOLE_MAP, settled].filter((c, i, a) => a.findIndex((x) => cameraKey(x) === cameraKey(c)) === i)
    // start a moment later, so a stage still finding its size (or a camera still settling) paints only once
    const run = window.setTimeout(async () => {
      for (const c of need) {
        if (painted.get(set)?.has(cameraKey(c))) continue
        const px = await paintInWorker({ W, H, rowHeight, cam: c, dpr, cw, ch, teams: heatTeams, regions: shapes.regions, grey, step: Math.max(3, Math.round(12 * dpr)), blurPx: 7.5 * HEAT_SCALE })
        if (stale) return
        const img = new ImageData(new Uint8ClampedArray(px.buffer as ArrayBuffer), cw, ch)
        const bmp = typeof createImageBitmap === 'function' ? await createImageBitmap(img) : imageCanvas(img)
        if (stale) return
        keep(set, { cam: c, img: bmp })
        draw.current(live.current)
      }
    }, PAINT_DELAY_MS)
    return () => {
      stale = true
      window.clearTimeout(run)
    }
  }, [set, settled, shapes, W, H, rowHeight, dpr, cw, ch, heatTeams, theme])

  if (!shapes || !d) return null
  const stats = regionStats(model, teams)
  const zoomed = sel.region
  const tip = sel.hoveredRegion && sel.hoveredRegion !== zoomed ? stats.get(sel.hoveredRegion) : undefined
  const tipShape = tip ? shapes.regions.find((f) => f.properties.region_id === tip.id) : undefined
  const c0 = tipShape ? d.path.centroid(tipShape) : null
  const tipAt = c0 ? [settled.k * c0[0] + settled.x, settled.k * c0[1] + settled.y] : null
  const hoveredTeam = sel.hovered ? model.byId.get(sel.hovered) : undefined
  const hotRegion = sel.hoveredRegion ?? hoveredTeam?.regionId ?? null
  const zoomTo = (id: string) => {
    if (id !== zoomed) dispatch({ type: 'region', id })
  }
  const label = (id: string, name: string) => {
    const r = stats.get(id)
    const few = !r || r.teams.length < MIN_TEAMS_FILL
    return `${name}: ${r && !few ? copy.map.average(r.mean!) : copy.map.tooFew}, ${copy.map.teams(r?.teams.length ?? 0)}`
  }
  const at = transformOf(settled)

  return (
    <div className="map-base">
      <svg className="layer-early" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
        <g ref={gBelow} transform={at} className="map-context">
          {d.context.map((p, i) => <path key={i} d={p} />)}
        </g>
      </svg>
      <canvas ref={canvas} className="map-heat layer-late" style={{ width: W, height: H }} aria-hidden="true" />
      <svg className="layer-late" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={copy.map.label}>
        <g ref={gAbove} transform={at}>
          <g className="map-lakes">
            {d.lakes.map((p, i) => <path key={i} d={p} />)}
          </g>
          {shapes.regions.map((f) => {
            const id = f.properties.region_id
            const cls = `region${hotRegion === id ? ' hot' : ''}${zoomed === id ? ' focus' : ''}`
            return (
              <path key={id} d={d.regions.get(id)} className={cls} fill="transparent"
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
        </g>
        <g ref={gDots} className="map-dots">
          {dots.map((p) => <circle key={p.id} r={2.5} data-x={p.x} data-y={p.y} transform={dotAt(settled, p.x, p.y)} />)}
        </g>
      </svg>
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
        <div className="tooltip region-tip" role="status" style={{ left: tipAt[0], top: tipAt[1] }}>
          <strong>{tip.name}</strong>
          <br />
          {tip.teams.length < MIN_TEAMS_FILL ? copy.map.tooFew : copy.map.average(tip.mean!)} · {copy.map.teams(tip.teams.length)}
          <span className="tip-marks">
            {tip.teams.map((t) => <TeamMark key={t.id} team={t} size={MARK.chart} />)}
          </span>
        </div>
      )}
      <MapLegend />
    </div>
  )
}

function imageCanvas(img: ImageData): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  c.getContext('2d')?.putImageData(img, 0, 0)
  return c
}

export function MapLegend({ mobile = false }: { mobile?: boolean }) {
  const theme = useTheme()
  const stops = HEAT.lut.filter((_, i) => i % 15 === 0 || i === 255).map((c, i, a) => `${c} ${((i / (a.length - 1)) * 100).toFixed(1)}%`)
  const grey = theme === 'light' ? HEAT.grey.light : HEAT.grey.dark
  return (
    <div className={mobile ? "map-legend mobile-map-legend" : "map-legend layer-late"}>
        <div className="ends"><span>{copy.map.bright}</span><span>{copy.map.doomed}</span></div>
        <span className="ramp" style={{ background: `linear-gradient(90deg, ${stops.join(', ')})` }} />
        <span className="sw"><span className="grey" style={{ background: grey }} />{copy.map.noneNearby}</span>
      </div>
  )
}
