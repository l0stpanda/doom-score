// The arena: one full-screen stage with every team as its logo mark. Chart / Map rearranges the same marks (keyed by
// team_id), so a selected team stays selected through the switch. The switch is staged in CSS (index.css, "stage"):
// base layers crossfade 150 ms -> marks move 400 ms (stagger <= 120 ms) -> labels and the region layer fade in 150 ms.
// Under reduced motion everything swaps instantly. Marks are buttons: Tab order (league, then score), Enter opens the
// card, screen-reader labels. M / C switch modes.
import { useEffect, useMemo } from 'react'
import { MARK } from '../config'
import { copy } from '../copy'
import { useReducedMotion, useSize, useVisibleTeams } from '../hooks'
import { chartLayout, mapLayout, type Pos } from '../layout'
import type { Team } from '../model'
import { useStore } from '../store'
import { withTransition } from '../transition'
import { ChartBase } from './ChartBase'
import { MapBase } from './MapBase'
import { TeamMark } from './marks'
import { TeamCard } from './TeamCard'

const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))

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
  const map = useMemo(() => mapLayout(visible, W, H, size), [visible, W, H, size])
  // teams filtered out keep a position (from the all-teams layout) so they fade in place
  const chartAll = useMemo(() => chartLayout(model, model.teams, W, H, size), [model, W, H, size])
  const mapAll = useMemo(() => mapLayout(model.teams, W, H, size), [model, W, H, size])
  const lay = sel.view === 'chart' ? chart : map
  const layAll = sel.view === 'chart' ? chartAll : mapAll

  // M / C switch modes (not while typing)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return
      if (e.key === 'm' || e.key === 'M') dispatch({ type: 'view', view: 'map' })
      if (e.key === 'c' || e.key === 'C') dispatch({ type: 'view', view: 'chart' })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dispatch])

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
    if (sel.region !== null && t.regionId !== sel.region) return 0.15
    if (sel.hoveredRegion !== null && sel.region === null && sel.view === 'map') return t.regionId === sel.hoveredRegion ? 1 : 0.35
    return 1
  }
  const open = (t: Team) => withTransition(() => dispatch({ type: 'select', id: t.id }))
  const hovered = sel.hovered ? model.byId.get(sel.hovered) : undefined
  const hoveredPos = hovered ? lay.pos.get(hovered.id) : undefined
  const hs = hovered ? model.score(hovered) : null

  return (
    <div className="stage" ref={box} data-view={sel.view} data-motion={reduce ? 'off' : 'on'}>
      <div className="stage-layer chart-layer" aria-hidden={sel.view !== 'chart'}>
        <ChartBase W={W} H={H} layout={chart} />
      </div>
      <div className="stage-layer map-layer" aria-hidden={sel.view !== 'map'}>
        <MapBase W={W} H={H} layout={map} teams={visible} active={sel.view === 'map'} />
      </div>
      <div className="marks" role="group" aria-label={copy.stage.label(sel.view)}>
        {order.map((t) => {
          const p: Pos | undefined = lay.pos.get(t.id) ?? layAll.pos.get(t.id)
          if (!p) return null
          const o = opacity(t)
          const s = model.score(t)
          const isHero = hero?.id === t.id
          const isSel = sel.selected === t.id
          const big = isHero || isSel
          const sz = big ? size + 8 : size
          const z = isSel ? 4 : isHero ? 3 : sel.hovered === t.id ? 2 : 1
          return (
            <button key={t.id} type="button" className={`mark-btn${big ? ' big' : ''}${isSel ? ' selected' : ''}`}
              style={{
                transform: `translate(${p.x - sz / 2}px, ${p.y - sz / 2}px)`,
                opacity: o,
                zIndex: z,
                transitionDelay: `${150 + Math.round((rankX.get(t.id) ?? 0) * 120)}ms, 0ms`,
              }}
              tabIndex={o === 0 ? -1 : 0} aria-hidden={o === 0 ? true : undefined}
              aria-label={markLabel(t, s, s === null ? null : model.band(s).label)}
              onMouseEnter={() => dispatch({ type: 'hover', id: t.id })}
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
