// The arena: one full-screen stage with every team as its logo mark. Chart / Map rearranges the same marks (keyed by
// team_id); switching to Map lets go of the team picked on the chart (store.ts). The switch is staged in CSS (index.css, "stage"):
// base layers crossfade 150 ms -> marks move 400 ms (stagger <= 120 ms) -> labels and the region layer fade in 150 ms.
// Under reduced motion everything swaps instantly. Marks are buttons: Tab order (league, then score), Enter opens the
// card, screen-reader labels. M / C switch modes.
// Map mode starts with no teams on it, only the heat surface and the regions: a selected team (and a storyline's teams)
// come through; clicking a region zooms the camera in and its teams appear, twice the size, spread evenly where they
// crowd, each with a line to a dot at its real spot. Esc (or the breadcrumb) zooms back out. The region stays the
// filter in Chart mode.
// Clicking a team opens the team panel along the bottom (Dock): the stage keeps the space above it, so the chart
// squeezes up and the map reframes, gliding once as the panel opens or closes, never while stepping between teams.
// Hover shows one line (name, score, nickname); a double-click goes straight to the team page.
// Typing in the header search highlights the teams that match, letter by letter: the rest dim on the chart, and on
// the map the matches come through. Where marks crowd on the chart they are nudged apart (layout.ts), each with a
// thin line back to a dot at its true spot.
import { useEffect, useMemo, useRef, useState } from 'react'
import { MARK, previewHeight } from '../config'
import { copy } from '../copy'
import { useReducedMotion, useShowHint, useSize, useStoryTeams, useVisibleTeams } from '../hooks'
import { cameraKey, chartLayout, frameCamera, mapLayout, mapRowHeight, regionCamera, type Pos } from '../layout'
import type { Team } from '../model'
import { mapShapes, regionStats } from '../regions'
import { matchesQuery, norm } from '../search'
import { useStore } from '../store'
import { ChartBase } from './ChartBase'
import { MapBase, ZOOM_MS } from './MapBase'
import { TeamMark } from './marks'
import { Dock } from './Dock'

const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))

/** Opacity of teams outside the region or storyline in Chart mode. */
const DIM = 0.15

/** "Colorado Rockies, MLB, doom 96, Doomed" */
function markLabel(t: Team, score: number | null, band: string | null): string {
  return score === null ? `${t.name}, ${t.league}, ${copy.notScored.toLowerCase()}` : `${t.name}, ${t.league}, doom ${score}, ${band!.toLowerCase()}`
}

export function Arena({ expandedChart = false }: { expandedChart?: boolean }) {
  const { model, sel, dispatch } = useStore()
  const [box, W, H] = useSize<HTMLDivElement>(1200, 680)
  const [previewExpanded, setPreviewExpanded] = useState(false)
  const reduce = useReducedMotion()
  const visible = useVisibleTeams()
  const visibleIds = useMemo(() => new Set(visible.map((t) => t.id)), [visible])
  const size = expandedChart ? (sel.leagues.size === 1 ? 30 : 20) : sel.leagues.size === 1 ? MARK.solo : MARK.chart
  // the team panel takes the bottom of the stage while a team is picked
  const requestedPanelHeight = previewHeight(W, H, previewExpanded)
  const panelHeight = sel.view === 'map' && W <= 950
    ? Math.min(requestedPanelHeight, Math.max(220, H - 200))
    : requestedPanelHeight
  const inset = sel.selected !== null ? panelHeight : 0
  // Expanding mobile details overlays the chart; it never compresses the chart a second time.
  const chartInset = sel.selected !== null && !expandedChart ? previewHeight(W, H) : 0
  const chartH = H - chartInset
  // the map only makes room while it is on show (moving its camera behind the chart would repaint the heat for nothing)
  const mapInset = sel.view === 'map' ? inset : 0
  const chart = useMemo(() => chartLayout(model, visible, W, chartH, size), [model, visible, W, chartH, size])
  // the map camera: framed on the region picked, else the whole map
  const shapes = mapShapes(model.topo)
  const framedTeams = useMemo(() => W <= 950 && sel.region
    ? new Set(visible.filter((t) => t.regionId === sel.region || t.id === sel.selected).map((t) => t.id))
    : null, [W, sel.region, sel.selected, visible])
  const mapTeams = useMemo(() => {
    if (framedTeams) return visible.filter((team) => framedTeams.has(team.id))
    // The overview's heat dots are drawn separately. With a dock open, keep
    // its team at its geographic location instead of fanning it around those dots.
    if (sel.view === 'map' && !sel.region && sel.selected) {
      return visible.filter((team) => team.id === sel.selected)
    }
    return visible
  }, [framedTeams, visible, sel.view, sel.region, sel.selected])
  const rowH = useMemo(() => mapRowHeight(mapTeams, W, size), [mapTeams, W, size])
  const cam = useMemo(() => {
    const selected = sel.selected ? model.byId.get(sel.selected) : undefined
    if (!sel.region) return frameCamera(W, H, rowH, mapInset, shapes?.regions, selected)
    const shape = shapes?.regions.find((f) => f.properties.region_id === sel.region)
    return regionCamera(W, H, rowH, visible.filter((t) => framedTeams ? framedTeams.has(t.id) : t.regionId === sel.region || t.id === sel.selected), shape, mapInset)
  }, [sel.region, sel.selected, model, shapes, W, H, rowH, visible, mapInset, framedTeams])
  // Zoomed-in marks spread out with lines to their real spots.
  const zoomedIn = sel.region !== null
  // Keep zoomed markers tappable without covering the heat map on narrow screens.
  const zoomedMapSize = W <= 950 ? 44 : size * 2
  const mapSize = zoomedIn ? zoomedMapSize : size
  const map = useMemo(() => mapLayout(mapTeams, W, H, mapSize, cam, size, zoomedIn, mapInset, framedTeams), [mapTeams, W, H, mapSize, cam, size, zoomedIn, mapInset, framedTeams])
  // teams filtered out keep a position (from the all-teams layout) so they fade in place
  const chartAll = useMemo(() => chartLayout(model, model.teams, W, chartH, size), [model, W, chartH, size])
  const mapAll = useMemo(() => mapLayout(model.teams, W, H, size, cam, size, false, mapInset), [model, W, H, size, cam, mapInset])
  const lay = sel.view === 'chart' ? chart : map
  const layAll = sel.view === 'chart' ? chartAll : mapAll

  // a camera move in Map mode, or the chart squeezing for the panel, glides (layers and marks together); a mode switch
  // has its own staging, and a new stage size (first measure, window resize) just jumps
  const glideKey = `${sel.view}|${W}x${H}|${sel.view === 'map' ? cameraKey(cam) : chartH}`
  const [zoom, setZoom] = useState({ key: glideKey, view: sel.view, size: `${W}x${H}`, moving: false })
  if (zoom.key !== glideKey)
    setZoom({ key: glideKey, view: sel.view, size: `${W}x${H}`, moving: zoom.view === sel.view && zoom.size === `${W}x${H}` && !reduce })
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
      if (e.key === 'Escape' && !sel.selected && sel.region) dispatch({ type: 'region', id: null })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dispatch, sel.selected, sel.region])

  // first switch to Map: say what the colour means
  const showHint = useShowHint()
  const prevView = useRef(sel.view)
  useEffect(() => {
    if (prevView.current === 'chart' && sel.view === 'map') showHint('map', box.current?.querySelector('.map-crumb') ?? box.current)
    prevView.current = sel.view
  })
  const story = useStoryTeams()
  // the layer switched away from stays until the switch has played (700 ms), then leaves the page
  const [shownView, setShownView] = useState(sel.view)
  useEffect(() => {
    if (shownView === sel.view) return
    const t = window.setTimeout(() => setShownView(sel.view), reduce ? 0 : 700)
    return () => window.clearTimeout(t)
  }, [sel.view, shownView, reduce])
  const gone = (v: typeof sel.view) => (sel.view !== v && shownView !== v ? ' gone' : '')

  // tab order and stagger order: league, then score (most doomed first)
  const order = useMemo(
    () => [...model.teams].sort((a, b) => a.league.localeCompare(b.league) || (model.score(b) ?? -1) - (model.score(a) ?? -1) || a.name.localeCompare(b.name)),
    [model],
  )
  const rankX = useMemo(() => {
    const xs = [...lay.pos.entries()].sort((a, b) => a[1].x - b[1].x).map(([id]) => id)
    return new Map(xs.map((id, i) => [id, i / Math.max(1, xs.length - 1)]))
  }, [lay])

  // the header search: null = nothing typed, else the ids it matches
  const q = norm(sel.query.trim())
  const hits = useMemo(() => (q ? new Set(model.teams.filter((t) => matchesQuery(t, q)).map((t) => t.id)) : null), [model, q])

  const opacity = (t: Team): number => {
    if (!visibleIds.has(t.id)) return 0
    if (sel.view === 'map') {
      // the whole map shows no teams; the selected team, search matches and a storyline's teams come through;
      // zoomed: the region's (search matches lit, the rest dimmed)
      if (t.id === sel.selected) return 1
      if (sel.region !== null) return t.regionId !== sel.region ? 0 : hits && !hits.has(t.id) ? DIM : 1
      if (hits) return hits.has(t.id) ? 1 : 0
      return story?.has(t.id) ? 1 : 0
    }
    if (hits && !hits.has(t.id)) return DIM
    if (sel.region !== null && t.regionId !== sel.region) return DIM
    if (story && !story.has(t.id)) return DIM
    return 1
  }
  // clicking the selected team again closes it
  const open = (t: Team) => dispatch({ type: 'select', id: sel.selected === t.id ? null : t.id })
  const hovered = sel.hovered ? model.byId.get(sel.hovered) : undefined
  const hoveredPos = hovered ? lay.pos.get(hovered.id) : undefined
  const hs = hovered ? model.score(hovered) : null
  const hw = hovered ? model.winPct(hovered) : null
  const rowShown = lay.row !== null && order.some((t) => opacity(t) > 0 && (lay.pos.get(t.id)?.y ?? 0) >= lay.row!.top)
  const regionStat = sel.region ? regionStats(model, visible).get(sel.region) : undefined
  const caption = sel.story
    ? copy.stories[sel.story].caption
    : sel.view === 'chart' && sel.region
      ? copy.regionCaption(model.regionName(sel.region), visible.filter((t) => t.regionId === sel.region).length, regionStat?.mean ?? null)
      : null

  return (
    <div className="stage" data-tour="stage" ref={box} data-view={sel.view} data-preview-open={sel.selected !== null} data-motion={reduce ? 'off' : 'on'}>
      <div className={`stage-layer chart-layer${gone('chart')}`} aria-hidden={sel.view !== 'chart'}>
        <ChartBase W={W} H={H} layout={chart} glide={zoom.moving && sel.view === 'chart'} />
      </div>
      <div className={`stage-layer map-layer${gone('map')}`} aria-hidden={sel.view !== 'map'}>
        <MapBase W={W} H={H} layout={map} rowHeight={rowH} cam={cam} animate={zoom.moving && sel.view === 'map'} teams={visible}
          active={sel.view === 'map'} showRow={sel.view === 'map' && rowShown} />
      </div>
      {((sel.view === 'map' && zoomedIn) || sel.view === 'chart') && (
        <svg key={sel.view} className={`leaders on-${sel.view}${zoom.moving ? ' moving' : ''}`} width={W} height={H} aria-hidden="true">
          {order.filter((t) => opacity(t) > 0).map((t) => {
            const p = lay.pos.get(t.id)
            if (!p?.anchor) return null
            return (
              <g key={t.id} style={opacity(t) < 1 ? { opacity: opacity(t) } : undefined}>
                <line x1={p.anchor[0]} y1={p.anchor[1]} x2={p.x} y2={p.y} />
                <circle cx={p.anchor[0]} cy={p.anchor[1]} r={sel.view === 'chart' ? 2 : 3} />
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
          const z = isSel ? 4 : sel.hovered === t.id ? 3 : hits?.has(t.id) ? 2 : 1
          return (
            <button key={t.id} type="button" className={`mark-btn${isSel ? ' big selected' : ''}`}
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
              onClick={() => open(t)}
              onDoubleClick={() => window.location.assign(`/team/${encodeURIComponent(t.id)}`)}>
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
          style={{ left: hoveredPos.x, top: hoveredPos.y, transform: (sel.view !== 'map' || W > 950) && hoveredPos.x > W - 220 ? 'translate(calc(-100% - 16px), -50%)' : undefined }}>
          <strong className="tip-name">{hovered.name}</strong>
          <dl>
            <dt>{copy.tip.doom}</dt>
            <dd style={hs === null ? undefined : { color: `var(--band-${model.band(hs).key}-ink)` }}>{hs ?? copy.tip.none}</dd>
            <dt>{model.recordMetric(hovered) === 'points percentage' ? 'Points %' : copy.tip.win}</dt>
            <dd>
              {hw === null ? copy.tip.none : copy.tip.pct(hw)}
              {hw !== null && hovered.expansion && <span className="muted"> {copy.tip.est}</span>}
            </dd>
          </dl>
          <p className="muted">{model.recordContext(hovered)}</p>
        </div>
      )}
      <Dock teams={visible} open={sel.selected !== null} height={panelHeight} expanded={previewExpanded} onToggle={() => setPreviewExpanded(!previewExpanded)} />
    </div>
  )
}

