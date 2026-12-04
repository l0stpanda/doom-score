// x = standing within league (0-100), y = doom score (1-100). Fixed scales; dashed lines at 50/50.
// Explore: interactive, every team shown. Story: `stage` a-e builds the chart up around `focus`.
// Marks are team logos (TeamMarkG, 20px); the ring carries the band. They are keyed by team_id and moved by transform,
// so stage changes animate (400 ms, CSS; off under reduced motion). The hovered / emphasised team is redrawn on top.
// Expansion teams whose marks would touch (they share an estimated record) are spread into a small cluster.
import { scaleLinear } from 'd3-scale'
import { MARK, QUADRANTS } from '../config'
import { copy } from '../copy'
import { useWidth } from '../hooks'
import type { Team } from '../model'
import { useStore } from '../store'
import { TeamMarkG } from './marks'

const M = { l: 52, r: 20, t: 20, b: 48 }

export type ScatterStage = 'a' | 'b' | 'c' | 'd' | 'e'

interface Props {
  teams: Team[]
  stage?: ScatterStage // undefined = Explore
  focus?: Team | null // story team
  onPick?: (t: Team) => void // click; default: select (opens the drawer)
}

interface Pt {
  t: Team
  sx: number // standing
  sy: number // score
  dx: number // cluster offset (px)
  dy: number
  cluster: number // teams sharing this spot (1 = alone)
}

/** Expansion teams in one league whose marks touch (chains of them): spread round their centre so each stays clickable. */
function spread(pts: Omit<Pt, 'dx' | 'dy' | 'cluster'>[], px: (sx: number) => number, py: (sy: number) => number): Pt[] {
  const out: Pt[] = pts.map((p) => ({ ...p, dx: 0, dy: 0, cluster: 1 }))
  const exp = pts.map((_, i) => i).filter((i) => pts[i].t.expansion)
  const parent = new Map(exp.map((i) => [i, i]))
  const root = (i: number): number => (parent.get(i) === i ? i : root(parent.get(i)!))
  for (const i of exp)
    for (const j of exp) {
      const a = pts[i]
      const b = pts[j]
      if (i < j && a.t.league === b.t.league && Math.hypot(px(a.sx) - px(b.sx), py(a.sy) - py(b.sy)) < MARK.chart)
        parent.set(root(j), root(i))
    }
  const groups = new Map<number, number[]>()
  for (const i of exp) groups.set(root(i), [...(groups.get(root(i)) ?? []), i])
  for (const idx of groups.values()) {
    if (idx.length < 2) continue
    const cx = idx.reduce((s, i) => s + px(pts[i].sx), 0) / idx.length
    const cy = idx.reduce((s, i) => s + py(pts[i].sy), 0) / idx.length
    const rad = MARK.chart * (idx.length > 3 ? 0.75 : 0.6)
    idx.forEach((i, j) => {
      const a = -Math.PI / 2 + (2 * Math.PI * j) / idx.length
      out[i] = {
        ...out[i],
        dx: cx + rad * Math.cos(a) - px(pts[i].sx),
        dy: cy + rad * Math.sin(a) - py(pts[i].sy),
        cluster: idx.length,
      }
    })
  }
  return out
}

export function QuadrantScatter({ teams, stage, focus = null, onPick }: Props) {
  const { model, sel, dispatch } = useStore()
  const [box, W] = useWidth<HTMLDivElement>(640)
  const H = Math.round(Math.max(320, Math.min(560, W * 0.75)))
  const x = scaleLinear().domain([0, 100]).range([M.l, W - M.r])
  const y = scaleLinear().domain([1, 100]).range([H - M.b, M.t])
  const pts = spread(
    teams
      .map((t) => ({ t, sx: model.standing(t), sy: model.score(t) }))
      .filter((p): p is { t: Team; sx: number; sy: number } => p.sx !== null && p.sy !== null),
    x,
    y,
  )
  const px = (p: Pt) => x(p.sx) + p.dx
  const py = (p: Pt) => y(p.sy) + p.dy
  const story = stage !== undefined
  const emphasis = story ? focus?.id ?? null : sel.selected ?? sel.yourTeam
  const hovered = pts.find((p) => p.t.id === sel.hovered)
  const selected = pts.find((p) => p.t.id === emphasis)
  const showLines = !story || stage >= 'c'
  const offDiagonal = (t: Team) => {
    const q = model.quadrant(t)
    return q === 'cliff' || q === 'rising'
  }

  /** 0 = hidden, 0.35 = muted, 0.15 = filtered out, 1 = shown. */
  const opacity = (t: Team): number => {
    if (!story) {
      if (sel.region !== null && t.regionId !== sel.region) return 0.15
      if (sel.hoveredRegion !== null && sel.region === null) return t.regionId === sel.hoveredRegion ? 1 : 0.35
      return emphasis !== null && t.id !== emphasis && sel.hovered !== t.id ? 0.35 : 1
    }
    const own = focus ? t.league === focus.league : true
    if (t.id === focus?.id) return stage === 'a' ? 0 : 1
    switch (stage) {
      case 'a':
        return 0
      case 'b':
      case 'c':
        return own ? 1 : 0
      case 'd':
        return own ? (offDiagonal(t) ? 1 : 0.35) : 0
      case 'e':
        return 0.35
    }
  }

  const corner = (key: keyof typeof QUADRANTS, cx: number, cy: number, anchor: 'start' | 'end') => (
    <text x={cx} y={cy} textAnchor={anchor} className="quadrant-label fade" style={{ opacity: showLines ? 1 : 0 }}>
      {QUADRANTS[key]}
    </text>
  )
  const pick = (t: Team) => (onPick ? onPick(t) : dispatch({ type: 'select', id: t.id }))
  const raised = [selected, hovered].filter((p, i, a): p is Pt => !!p && opacity(p.t) > 0 && a.indexOf(p) === i)
  return (
    <div className="scatter" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img"
        aria-label={`${copy.yAxis} against ${copy.xAxis}; ${pts.length} teams`}>
        <line x1={M.l} x2={W - M.r} y1={H - M.b} y2={H - M.b} className="axis" />
        <line x1={M.l} x2={M.l} y1={M.t} y2={H - M.b} className="axis" />
        {[0, 50, 100].map((v) => (
          <text key={`x${v}`} x={x(v)} y={H - M.b + 18} textAnchor="middle" className="tick-label">{v}</text>
        ))}
        {[1, 50, 100].map((v) => (
          <text key={`y${v}`} x={M.l - 12} y={y(v)} textAnchor="end" dominantBaseline="central" className="tick-label">{v}</text>
        ))}
        <text x={(M.l + W - M.r) / 2} y={H - 6} textAnchor="middle" className="axis-title">{copy.xAxis}</text>
        <text transform={`translate(12 ${(M.t + H - M.b) / 2}) rotate(-90)`} textAnchor="middle" className="axis-title">{copy.yAxis}</text>
        <g className="fade" style={{ opacity: showLines ? 1 : 0 }}>
          <line x1={x(50)} x2={x(50)} y1={M.t} y2={H - M.b} className="fifty" />
          <line x1={M.l} x2={W - M.r} y1={y(50)} y2={y(50)} className="fifty" />
        </g>
        {corner('doomedNow', M.l + 8, M.t + 12, 'start')}
        {corner('cliff', W - M.r - 8, M.t + 12, 'end')}
        {corner('rising', M.l + 8, H - M.b - 8, 'start')}
        {corner('contender', W - M.r - 8, H - M.b - 8, 'end')}
        {pts.map((p) => {
          const o = opacity(p.t)
          return (
            <g key={p.t.id} className="dot" style={{ transform: `translate(${px(p)}px, ${py(p)}px)`, opacity: o }}
              aria-hidden={o === 0 ? true : undefined} pointerEvents={o === 0 ? 'none' : undefined}
              onMouseEnter={() => dispatch({ type: 'hover', id: p.t.id })}
              onMouseLeave={() => dispatch({ type: 'hover', id: null })}
              onClick={() => pick(p.t)}>
              <title>{`${p.t.name} (${p.t.league}): ${p.sy}, ${model.band(p.sy).label}`}</title>
              <TeamMarkG team={p.t} size={MARK.chart} />
            </g>
          )
        })}
        {/* hovered and emphasised marks redrawn on top so they are never hidden */}
        {raised.map((p) => (
          <g key={`top-${p.t.id}`} className="raised" transform={`translate(${px(p)} ${py(p)})`} pointerEvents="none">
            <TeamMarkG team={p.t} size={MARK.chart + 4} />
          </g>
        ))}
        {hovered && hovered.t.id !== selected?.t.id && opacity(hovered.t) > 0 && (
          <circle cx={px(hovered)} cy={py(hovered)} r={MARK.chart / 2 + 5} className="hover-ring" />
        )}
        {selected && opacity(selected.t) > 0 && (
          <g className="selected-mark">
            <circle cx={px(selected)} cy={py(selected)} r={MARK.chart / 2 + 6}
              className={`ring${story && stage === 'e' ? ' pulse' : ''}`} />
            <text x={px(selected) + (selected.sx > 80 ? -20 : 20)} y={py(selected) + (selected.sy > 88 ? 22 : 0)}
              dominantBaseline="central" textAnchor={selected.sx > 80 ? 'end' : 'start'} className="direct-label">
              {selected.t.name}
            </text>
          </g>
        )}
      </svg>
      {hovered && opacity(hovered.t) > 0 && (
        <div className="tooltip" role="status" style={{ left: px(hovered), top: py(hovered) }}>
          <strong>{hovered.t.name}</strong> · {hovered.t.league}
          <br />
          {hovered.sy} · {model.band(hovered.sy).label}
          {hovered.cluster > 1 && (
            <>
              <br />
              <span className="muted">{copy.expansionCluster(hovered.cluster)}</span>
            </>
          )}
        </div>
      )}
    </div>
  )
}
