// The arena: one full-screen stage with every team as its logo mark. Chart / Map rearranges the same marks (keyed by
// team_id), so a selected team stays selected through the switch. The switch is staged in CSS (index.css, "stage"):
// base layers crossfade 150 ms -> marks move 400 ms (stagger <= 120 ms) -> labels and the region layer fade in 150 ms.
// Under reduced motion everything swaps instantly. Marks are buttons: Tab order (league, then score), Enter opens the
// card, screen-reader labels. M / C switch modes.
// Map mode starts with no teams on it, only the heat surface and the regions: a selected team (and a storyline's teams)
// come through; clicking a region zooms the camera in and its teams appear. Esc (or the breadcrumb) zooms back out.
// The region stays the filter in Chart mode, where its teams stand out and the rest dim.
import { useEffect, useMemo, useRef, useState } from 'react'
import { MARK } from '../config'
import { copy } from '../copy'
import { useReducedMotion, useShowHint, useSize, useStoryTeams, useVisibleTeams } from '../hooks'
import { cameraKey, chartLayout, mapLayout, mapRowHeight, regionCamera, WHOLE_MAP, type Pos } from '../layout'
import type { Team } from '../model'
import { mapShapes, regionStats } from '../regions'
import { useStore } from '../store'
import { withTransition } from '../transition'
import { ChartBase } from './ChartBase'
import { MapBase, ZOOM_MS } from './MapBase'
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

export function Arena() {
  const { model, sel, dispatch } = useStore()
  const [box, W, H] = useSize<HTMLDivElement>(1200, 680)
  const reduce = useReducedMotion()
  const visible = useVisibleTeams()
  const visibleIds = useMemo(() => new Set(visible.map((t) => t.id)), [visible])
  const size = sel.leagues.size === 1 ? MARK.list : MARK.chart
  const chart = useMemo(() => chartLayout(model, visible, W, H, size), [model, visible, W, H, size])
  // the map camera: the whole map, or framed on the region picked
  const rowH = useMemo(() => mapRowHeight(visible, W, size), [visible, W, size])
  const cam = useMemo(() => {
    if (!sel.region) return WHOLE_MAP
    const shape = mapShapes(model.topo)?.regions.find((f) => f.properties.region_id === sel.region)
    return regionCamera(W, H, rowH, visible.filter((t) => t.regionId === sel.region), shape)
  }, [sel.region, model, W, H, rowH, visible])
  // zoomed in, there is room for the larger marks
  const mapSize = sel.region ? MARK.list : size
  const map = useMemo(() => mapLayout(visible, W, H, mapSize, cam, size), [visible, W, H, mapSize, cam, size])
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

  const featured = useMemo(() => model.featured(), [model])
  const hero = (sel.yourTeam ? model.byId.get(sel.yourTeam) : null) ?? featured
  const heroIsFeatured = !sel.yourTeam && hero !== null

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
          active={sel.view === 'map'} showRow={sel.view === 'map' && rowShown} />
      </div>
      {caption && <p className="stage-caption" role="status">{caption}</p>}
      <div className="marks" role="group" aria-label={copy.stage.label(sel.view)}>
        {order.map((t) => {
          const p: Pos | undefined = lay.pos.get(t.id) ?? layAll.pos.get(t.id)
          if (!p) return null
          const o = opacity(t)
          const s = model.score(t)
          const isHero = hero?.id === t.id
          const isSel = sel.selected === t.id
          const big = isHero || isSel
          const base = sel.view === 'map' && !(lay.row && p.y >= lay.row.top) ? mapSize : size
          const sz = big ? base + 8 : base
          const z = isSel ? 4 : isHero ? 3 : sel.hovered === t.id ? 2 : 1
          return (
            <button key={t.id} type="button" className={`mark-btn${big ? ' big' : ''}${isSel ? ' selected' : ''}`}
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
              {big && <span className="ink-ring" aria-hidden="true" />}
              {isHero && (
                <span className={`direct ${lay.row && p.y >= lay.row.top ? 'above' : p.x > W - 180 ? 'left' : 'right'}`} aria-hidden="true">
                  {t.name}
                  {heroIsFeatured && <em> · {copy.featured}</em>}
                </span>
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
