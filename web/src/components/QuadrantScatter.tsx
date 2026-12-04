// x = standing within league (0-100), y = doom score (1-100). Fixed scales; dashed lines at 50/50.
// Explore: interactive, every team shown. Story: `stage` a-e builds the chart up around `focus`.
// Dots are keyed by team_id and moved by transform, so stage changes animate (400 ms, CSS; off under reduced motion).
import { scaleLinear } from 'd3-scale'
import { QUADRANTS } from '../config'
import { copy } from '../copy'
import type { Team } from '../model'
import { useStore } from '../store'

const W = 640
const H = 480
const M = { l: 48, r: 16, t: 16, b: 44 }

export type ScatterStage = 'a' | 'b' | 'c' | 'd' | 'e'

interface Props {
  teams: Team[]
  stage?: ScatterStage // undefined = Explore
  focus?: Team | null // story team
  onPick?: (t: Team) => void // click; default: select (opens the drawer)
}

export function QuadrantScatter({ teams, stage, focus = null, onPick }: Props) {
  const { model, sel, dispatch } = useStore()
  const x = scaleLinear().domain([0, 100]).range([M.l, W - M.r])
  const y = scaleLinear().domain([1, 100]).range([H - M.b, M.t])
  const pts = teams
    .map((t) => ({ t, sx: model.standing(t), sy: model.score(t) }))
    .filter((p): p is { t: Team; sx: number; sy: number } => p.sx !== null && p.sy !== null)
  const story = stage !== undefined
  const emphasis = story ? focus?.id ?? null : sel.selected ?? sel.yourTeam
  const hovered = pts.find((p) => p.t.id === sel.hovered)
  const selected = pts.find((p) => p.t.id === emphasis)
  const showLines = !story || stage >= 'c'
  const offDiagonal = (t: Team) => {
    const q = model.quadrant(t)
    return q === 'cliff' || q === 'rising'
  }

  /** 0 = hidden, 0.35 = muted, 1 = shown. */
  const opacity = (t: Team): number => {
    if (!story) {
      if (sel.region !== null && t.regionId !== sel.region) return 0.15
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
  return (
    <div className="scatter">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${copy.yAxis} against ${copy.xAxis}; ${pts.length} teams`}>
        <line x1={M.l} x2={W - M.r} y1={H - M.b} y2={H - M.b} className="axis" />
        <line x1={M.l} x2={M.l} y1={M.t} y2={H - M.b} className="axis" />
        {[0, 50, 100].map((v) => (
          <text key={`x${v}`} x={x(v)} y={H - M.b + 16} textAnchor="middle" className="tick-label">{v}</text>
        ))}
        {[1, 50, 100].map((v) => (
          <text key={`y${v}`} x={M.l - 8} y={y(v)} textAnchor="end" dominantBaseline="central" className="tick-label">{v}</text>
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
        {pts.map(({ t, sx, sy }) => {
          const b = model.band(sy)
          const o = opacity(t)
          return (
            <g key={t.id} className="dot" style={{ transform: `translate(${x(sx)}px, ${y(sy)}px)`, opacity: o }}
              aria-hidden={o === 0 ? true : undefined}>
              <circle r={6} className="mark" fill={t.expansion ? 'var(--ground)' : b.color}
                stroke={t.expansion ? b.color : 'var(--ground)'} strokeWidth={t.expansion ? 1.8 : 0.8}
                pointerEvents={o === 0 ? 'none' : undefined}
                onMouseEnter={() => dispatch({ type: 'hover', id: t.id })}
                onMouseLeave={() => dispatch({ type: 'hover', id: null })}
                onClick={() => pick(t)}>
                <title>{`${t.name} (${t.league}): ${sy}, ${b.label}`}</title>
              </circle>
            </g>
          )
        })}
        {hovered && hovered.t.id !== selected?.t.id && opacity(hovered.t) > 0 && (
          <circle cx={x(hovered.sx)} cy={y(hovered.sy)} r={9} className="hover-ring" />
        )}
        {selected && opacity(selected.t) > 0 && (
          <g className="selected-mark">
            <circle cx={x(selected.sx)} cy={y(selected.sy)} r={10} className={`ring${story && stage === 'e' ? ' pulse' : ''}`} />
            <text x={x(selected.sx) + (selected.sx > 80 ? -14 : 14)} y={y(selected.sy) + (selected.sy > 88 ? 18 : 0)}
              dominantBaseline="central" textAnchor={selected.sx > 80 ? 'end' : 'start'} className="direct-label">
              {selected.t.name}
            </text>
          </g>
        )}
      </svg>
      {hovered && opacity(hovered.t) > 0 && (
        <div className="tooltip" role="status"
          style={{ left: `${(x(hovered.sx) / W) * 100}%`, top: `${(y(hovered.sy) / H) * 100}%` }}>
          <strong>{hovered.t.name}</strong> · {hovered.t.league}
          <br />
          {hovered.sy} · {model.band(hovered.sy).label}
        </div>
      )}
    </div>
  )
}
