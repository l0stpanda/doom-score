// The arena: one full-screen stage with every team as its logo mark. Chart / Map rearranges the same marks (keyed by
// team_id), so a selected team stays selected through the switch. The switch is staged in CSS (index.css, "stage"):
// base layers crossfade 150 ms -> marks move 400 ms (stagger <= 120 ms) -> labels and the region layer fade in 150 ms.
// Under reduced motion everything swaps instantly. Marks are buttons: Tab order (league, then score), Enter opens the
// card, screen-reader labels. M / C switch modes.
// Map mode starts with no teams on it, only the heat surface and the regions: a selected team (and a storyline's teams)
// come through; clicking a region zooms the camera in and its teams appear, twice the size, spread evenly where they
// crowd, each with a line to a dot at its real spot. Esc (or the breadcrumb) zooms back out. Pinch (trackpad or touch)
// and drag move the map's camera only, never the page. The region stays the filter in Chart mode.
import { geoContains, geoPath } from 'd3-geo'
import { useEffect, useMemo, useRef, useState } from 'react'
import { MARK } from '../config'
import { copy } from '../copy'
import { useReducedMotion, useShowHint, useSize, useStoryTeams, useVisibleTeams } from '../hooks'
import {
  cameraKey, chartLayout, clampCamera, LEVEL_IN, LEVEL_OUT, mapLayout, mapProjection, mapRowHeight, regionCamera, WHOLE_MAP,
  zoomAbout, type Camera, type Pos,
} from '../layout'
import type { Team } from '../model'
import { mapShapes, regionStats } from '../regions'
import { useStore } from '../store'
import { withTransition } from '../transition'
import { ChartBase } from './ChartBase'
import { MapBase, ZOOM_MS, type MapCtrl } from './MapBase'
import { TeamMark } from './marks'
import { TeamCard } from './TeamCard'

const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))

/** Opacity of teams outside the region or storyline in Chart mode. */
const DIM = 0.15

/** "Colorado Rockies, MLB, doom 96, Doomed" */
function markLabel(t: Team, score: number | null, band: string | null): string {
  return score === null ? `${t.name}, ${t.league}, ${copy.notScored.toLowerCase()}` : `${t.name}, ${t.league}, doom ${score}, ${band!.toLowerCase()}`
}

/** How long after the last pinch or scroll step the map settles (lays the marks out again, picks the region). */
const SETTLE_MS = 160
/** A press that moves further than this is a drag, not a click. */
const DRAG_PX = 5

export function Arena() {
  const { model, sel, dispatch } = useStore()
  const [box, W, H] = useSize<HTMLDivElement>(1200, 680)
  const reduce = useReducedMotion()
  const visible = useVisibleTeams()
  const visibleIds = useMemo(() => new Set(visible.map((t) => t.id)), [visible])
  const size = sel.leagues.size === 1 ? MARK.list : MARK.chart
  const chart = useMemo(() => chartLayout(model, visible, W, H, size), [model, visible, W, H, size])
  // the map camera: where a pinch or drag left it, else framed on the region picked, else the whole map
  const rowH = useMemo(() => mapRowHeight(visible, W, size), [visible, W, size])
  const shapes = mapShapes(model.topo)
  const cam = useMemo(() => {
    if (sel.camera) return sel.camera
    if (!sel.region) return WHOLE_MAP
    const shape = shapes?.regions.find((f) => f.properties.region_id === sel.region)
    return regionCamera(W, H, rowH, visible.filter((t) => t.regionId === sel.region), shape)
  }, [sel.camera, sel.region, shapes, W, H, rowH, visible])
  // zoomed in: marks twice the size, crowds spread evenly with lines to their real spots
  const zoomedIn = sel.region !== null
  const mapSize = zoomedIn ? size * 2 : size
  const map = useMemo(() => mapLayout(visible, W, H, mapSize, cam, size, zoomedIn), [visible, W, H, mapSize, cam, size, zoomedIn])
  // teams filtered out keep a position (from the all-teams layout) so they fade in place
  const chartAll = useMemo(() => chartLayout(model, model.teams, W, H, size), [model, W, H, size])
  const mapAll = useMemo(() => mapLayout(model.teams, W, H, size), [model, W, H, size])
  const lay = sel.view === 'chart' ? chart : map
  const layAll = sel.view === 'chart' ? chartAll : mapAll

  // a camera move inside Map mode animates (the layers and the marks together); a mode switch has its own staging
  const camK = sel.view === 'map' ? cameraKey(cam) : null
  const [zoom, setZoom] = useState({ key: camK, moving: false })
  if (zoom.key !== camK) setZoom({ key: camK, moving: zoom.key !== null && camK !== null && !reduce })
  useEffect(() => {
    if (!zoom.moving) return
    const t = window.setTimeout(() => setZoom((z) => ({ ...z, moving: false })), ZOOM_MS + 50)
    return () => window.clearTimeout(t)
  }, [zoom])

  // M / C switch modes (not while typing); Esc zooms out / clears the region once no card is open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return
      if (e.key === 'm' || e.key === 'M') dispatch({ type: 'view', view: 'map' })
      if (e.key === 'c' || e.key === 'C') dispatch({ type: 'view', view: 'chart' })
      if (e.key === 'Escape' && !sel.selected && (sel.region || sel.camera)) dispatch({ type: 'region', id: null })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dispatch, sel.selected, sel.region, sel.camera])

  // ---- pinch, trackpad and drag move the map camera (never the page) ----
  const ctrl = useRef<MapCtrl | null>(null)
  const now = useRef({ cam, W, H, rowH, region: sel.region, view: sel.view })
  useEffect(() => {
    now.current = { cam, W, H, rowH, region: sel.region, view: sel.view }
  })
  useEffect(() => {
    const el = box.current
    if (!el) return
    let settle = 0
    let suppressClick = false
    const pts = new Map<number, [number, number]>()
    let start: { cam: Camera; pts: [number, number][] } | null = null
    let dragging = false
    const local = (e: { clientX: number; clientY: number }): [number, number] => {
      const r = el.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top]
    }
    // marks follow the camera between layouts: scaled positions, same size
    const follow = (c: Camera) => {
      const from = now.current.cam
      const f = c.k / from.k
      for (const m of el.querySelectorAll<HTMLElement>('.mark-btn[data-on="map"]')) {
        const x = Number(m.dataset.x)
        const y = Number(m.dataset.y)
        const s = Number(m.dataset.s)
        const nx = m.dataset.row ? x : c.x + f * (x - from.x)
        const ny = m.dataset.row ? y : c.y + f * (y - from.y)
        m.style.transform = `translate(${nx - s / 2}px, ${ny - s / 2}px)`
      }
    }
    const move = (c: Camera) => {
      const { W, H, rowH } = now.current
      const next = clampCamera(c, W, H - rowH)
      el.classList.add('gesturing')
      ctrl.current?.apply(next)
      follow(next)
      window.clearTimeout(settle)
      settle = window.setTimeout(commit, SETTLE_MS)
    }
    // when the gesture rests: zoomed far enough in, the region at the centre is the one on show
    const commit = () => {
      window.clearTimeout(settle)
      const c = ctrl.current?.live()
      el.classList.remove('gesturing')
      if (!c) return
      const { W, H, rowH, region } = now.current
      let next = region
      if (c.k >= LEVEL_IN) next = regionAt(c, W, H, rowH) ?? region
      else if (c.k < LEVEL_OUT) next = null
      dispatch({ type: 'camera', camera: c.k <= 1.02 ? null : c, region: next })
    }
    const onWheel = (e: WheelEvent) => {
      if (now.current.view !== 'map') return
      const live = ctrl.current?.live() ?? WHOLE_MAP
      const [px, py] = local(e)
      if (e.ctrlKey || e.metaKey) {
        // a trackpad pinch (browsers send it as a ctrl + wheel): zoom the map, not the page
        e.preventDefault()
        const d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
        move(zoomAbout(live, Math.exp(-Math.max(-60, Math.min(60, d)) * 0.012), px, py))
      } else if (live.k > 1.001) {
        // zoomed in: two-finger scroll pans the map
        e.preventDefault()
        const k = e.deltaMode === 1 ? 16 : 1
        move({ ...live, x: live.x - e.deltaX * k, y: live.y - e.deltaY * k })
      }
    }
    const onDown = (e: PointerEvent) => {
      if (now.current.view !== 'map' || (e.pointerType === 'mouse' && e.button !== 0)) return
      pts.set(e.pointerId, local(e))
      start = { cam: ctrl.current?.live() ?? WHOLE_MAP, pts: [...pts.values()] }
      dragging = false
    }
    const onMove = (e: PointerEvent) => {
      if (!pts.has(e.pointerId) || !start) return
      pts.set(e.pointerId, local(e))
      const p = [...pts.values()]
      if (p.length >= 2 && start.pts.length >= 2) {
        const d0 = Math.hypot(start.pts[0][0] - start.pts[1][0], start.pts[0][1] - start.pts[1][1]) || 1
        const d1 = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1])
        const m0 = [(start.pts[0][0] + start.pts[1][0]) / 2, (start.pts[0][1] + start.pts[1][1]) / 2]
        const m1 = [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2]
        const z = zoomAbout(start.cam, d1 / d0, m0[0], m0[1])
        dragging = true
        move({ ...z, x: z.x + m1[0] - m0[0], y: z.y + m1[1] - m0[1] })
      } else if (p.length === 1 && start.cam.k > 1.001) {
        const dx = p[0][0] - start.pts[0][0]
        const dy = p[0][1] - start.pts[0][1]
        if (!dragging && Math.hypot(dx, dy) < DRAG_PX) return
        if (!dragging) el.setPointerCapture?.(e.pointerId)
        dragging = true
        move({ ...start.cam, x: start.cam.x + dx, y: start.cam.y + dy })
      }
    }
    const onUp = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId)) return
      if (dragging) {
        suppressClick = true
        commit()
      }
      // a lifted finger: the other one (if any) carries on from here
      start = pts.size ? { cam: ctrl.current?.live() ?? WHOLE_MAP, pts: [...pts.values()] } : null
      if (!pts.size) dragging = false
    }
    const onClick = (e: MouseEvent) => {
      if (!suppressClick) return
      suppressClick = false
      e.stopPropagation()
      e.preventDefault()
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onUp)
    el.addEventListener('click', onClick, true)
    return () => {
      window.clearTimeout(settle)
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
      el.removeEventListener('click', onClick, true)
    }
  }, [box, dispatch]) // eslint-disable-line react-hooks/exhaustive-deps

  /** The region under the middle of the map at camera c (over water: the region whose centre is nearest). */
  function regionAt(c: Camera, W: number, H: number, rowH: number): string | null {
    if (!shapes) return null
    const proj = mapProjection(W, H, rowH)
    const mid: [number, number] = [(W / 2 - c.x) / c.k, ((H - rowH) / 2 - c.y) / c.k]
    const ll = proj.invert?.(mid)
    const hit = ll ? shapes.regions.find((f) => geoContains(f, ll)) : undefined
    if (hit) return hit.properties.region_id
    const path = geoPath(proj)
    let best: string | null = null
    let bd = Infinity
    for (const f of shapes.regions) {
      const [x, y] = path.centroid(f)
      const d = (x - mid[0]) ** 2 + (y - mid[1]) ** 2
      if (d < bd) {
        bd = d
        best = f.properties.region_id
      }
    }
    return best
  }

  // first switch to Map: say what the colour means
  const showHint = useShowHint()
  const prevView = useRef(sel.view)
  useEffect(() => {
    if (prevView.current === 'chart' && sel.view === 'map') showHint('map', box.current?.querySelector('.map-crumb') ?? box.current)
    prevView.current = sel.view
  })
  const story = useStoryTeams()

  // tab order and stagger order: league, then score (most doomed first)
  const order = useMemo(
    () => [...model.teams].sort((a, b) => a.league.localeCompare(b.league) || (model.score(b) ?? -1) - (model.score(a) ?? -1) || a.name.localeCompare(b.name)),
    [model],
  )
  const rankX = useMemo(() => {
    const xs = [...lay.pos.entries()].sort((a, b) => a[1].x - b[1].x).map(([id]) => id)
    return new Map(xs.map((id, i) => [id, i / Math.max(1, xs.length - 1)]))
  }, [lay])

  const opacity = (t: Team): number => {
    if (!visibleIds.has(t.id)) return 0
    if (sel.view === 'map') {
      // the whole map shows no teams; the selected team and a storyline's teams come through; zoomed: the region's
      if (t.id === sel.selected) return 1
      if (sel.region !== null) return t.regionId === sel.region ? 1 : 0
      return story?.has(t.id) ? 1 : 0
    }
    if (sel.region !== null && t.regionId !== sel.region) return DIM
    if (story && !story.has(t.id)) return DIM
    return 1
  }
  const open = (t: Team) => withTransition(() => dispatch({ type: 'select', id: t.id }))
  const hovered = sel.hovered ? model.byId.get(sel.hovered) : undefined
  const hoveredPos = hovered ? lay.pos.get(hovered.id) : undefined
  const hs = hovered ? model.score(hovered) : null
  const rowShown = lay.row !== null && order.some((t) => opacity(t) > 0 && (lay.pos.get(t.id)?.y ?? 0) >= lay.row!.top)
  const regionStat = sel.region ? regionStats(model, visible).get(sel.region) : undefined
  const caption = sel.story
    ? copy.stories[sel.story].caption
    : sel.view === 'chart' && sel.region
      ? copy.regionCaption(model.regionName(sel.region), visible.filter((t) => t.regionId === sel.region).length, regionStat?.mean ?? null)
      : null

  return (
    <div className="stage" ref={box} data-view={sel.view} data-motion={reduce ? 'off' : 'on'}>
      <div className="stage-layer chart-layer" aria-hidden={sel.view !== 'chart'}>
        <ChartBase W={W} H={H} layout={chart} />
      </div>
      <div className="stage-layer map-layer" aria-hidden={sel.view !== 'map'}>
        <MapBase W={W} H={H} layout={map} rowHeight={rowH} cam={cam} animate={zoom.moving} teams={visible}
          active={sel.view === 'map'} showRow={sel.view === 'map' && rowShown} ctrlRef={ctrl} />
      </div>
      {sel.view === 'map' && zoomedIn && (
        <svg className={`leaders${zoom.moving ? ' moving' : ''}`} width={W} height={H} aria-hidden="true">
          {order.filter((t) => opacity(t) > 0).map((t) => {
            const p = map.pos.get(t.id)
            if (!p?.anchor) return null
            return (
              <g key={t.id}>
                <line x1={p.anchor[0]} y1={p.anchor[1]} x2={p.x} y2={p.y} />
                <circle cx={p.anchor[0]} cy={p.anchor[1]} r={3} />
              </g>
            )
          })}
        </svg>
      )}
      {caption && <p className="stage-caption" role="status">{caption}</p>}
      <div className="marks" role="group" aria-label={copy.stage.label(sel.view)}>
        {order.map((t) => {
          const p: Pos | undefined = lay.pos.get(t.id) ?? layAll.pos.get(t.id)
          if (!p) return null
          const o = opacity(t)
          const s = model.score(t)
          const isSel = sel.selected === t.id
          const inRow = lay.row !== null && p.y >= lay.row.top
          const base = sel.view === 'map' && !inRow ? mapSize : size
          const sz = isSel ? base + 8 : base
          const z = isSel ? 4 : sel.hovered === t.id ? 2 : 1
          return (
            <button key={t.id} type="button" className={`mark-btn${isSel ? ' big selected' : ''}`}
              data-on={sel.view === 'map' && o > 0 ? 'map' : undefined} data-x={p.x} data-y={p.y} data-s={sz}
              data-row={inRow ? '1' : undefined}
              style={{
                transform: `translate(${p.x - sz / 2}px, ${p.y - sz / 2}px)`,
                opacity: o,
                zIndex: z,
                ...(zoom.moving
                  ? { transition: `transform ${ZOOM_MS}ms cubic-bezier(0.65, 0, 0.35, 1), opacity 150ms ease-out ${o > 0 ? ZOOM_MS - 150 : 0}ms` }
                  : { transitionDelay: `${150 + Math.round((rankX.get(t.id) ?? 0) * 120)}ms, 0ms` }),
              }}
              tabIndex={o === 0 ? -1 : 0} aria-hidden={o === 0 ? true : undefined}
              aria-label={markLabel(t, s, s === null ? null : model.band(s).label)}
              onMouseEnter={(e) => {
                dispatch({ type: 'hover', id: t.id })
                if (sel.view === 'chart' && s !== null) showHint('hover', e.currentTarget)
              }}
              onMouseLeave={() => dispatch({ type: 'hover', id: null })}
              onFocus={() => dispatch({ type: 'hover', id: t.id })}
              onBlur={() => dispatch({ type: 'hover', id: null })}
              onClick={() => open(t)}>
              <TeamMark team={t} size={sz} />
              {isSel && <span className="ink-ring" aria-hidden="true" />}
              {isSel && (
                <span className={`direct ${inRow ? 'above' : p.x > W - 180 ? 'left' : 'right'}`} aria-hidden="true">{t.name}</span>
              )}
            </button>
          )
        })}
      </div>
      {hovered && hoveredPos && opacity(hovered) > 0 && (
        <div className="tooltip mark-tip" role="status"
          style={{ left: hoveredPos.x, top: hoveredPos.y, transform: hoveredPos.x > W - 240 ? 'translate(calc(-100% - 18px), -50%)' : undefined }}>
          <TeamMark team={hovered} size={MARK.list} />
          <span>
            <strong>{hovered.name}</strong> · {hovered.league}
            <br />
            {hs === null ? copy.notScored : `${hs} · ${model.band(hs).label}`}
            {hoveredPos.cluster > 1 && sel.view === 'chart' && hovered.expansion && (
              <>
                <br />
                <span className="muted">{copy.expansionCluster(hoveredPos.cluster)}</span>
              </>
            )}
          </span>
        </div>
      )}
      <TeamCard teams={visible} />
    </div>
  )
}
