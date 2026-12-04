// x = standing within league (0-100), y = doom score (1-100). Fixed scales; dashed lines at 50/50.
import { scaleLinear } from 'd3-scale'
import { QUADRANTS } from '../config'
import { copy } from '../copy'
import type { Team } from '../model'
import { useStore } from '../store'

const W = 640
const H = 480
const M = { l: 48, r: 16, t: 16, b: 44 }

export function QuadrantScatter({ teams, interactive = true }: { teams: Team[]; interactive?: boolean }) {
  const { model, sel, dispatch } = useStore()
  const x = scaleLinear().domain([0, 100]).range([M.l, W - M.r])
  const y = scaleLinear().domain([1, 100]).range([H - M.b, M.t])
  const pts = teams
    .map((t) => ({ t, sx: model.standing(t), sy: model.score(t) }))
    .filter((p): p is { t: Team; sx: number; sy: number } => p.sx !== null && p.sy !== null)
  const emphasis = sel.selected ?? sel.yourTeam
  const hovered = pts.find((p) => p.t.id === sel.hovered)
  const selected = pts.find((p) => p.t.id === emphasis)
  const regionDim = (t: Team) => sel.region !== null && t.regionId !== sel.region
  const corner = (key: keyof typeof QUADRANTS, cx: number, cy: number, anchor: 'start' | 'end') => (
    <text x={cx} y={cy} textAnchor={anchor} className="quadrant-label">{QUADRANTS[key]}</text>
  )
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
        <line x1={x(50)} x2={x(50)} y1={M.t} y2={H - M.b} className="fifty" />
        <line x1={M.l} x2={W - M.r} y1={y(50)} y2={y(50)} className="fifty" />
        {corner('doomedNow', M.l + 8, M.t + 12, 'start')}
        {corner('cliff', W - M.r - 8, M.t + 12, 'end')}
        {corner('rising', M.l + 8, H - M.b - 8, 'start')}
        {corner('contender', W - M.r - 8, H - M.b - 8, 'end')}
        {pts.map(({ t, sx, sy }) => {
          const b = model.band(sy)
          const muted = (emphasis !== null && t.id !== emphasis && sel.hovered !== t.id) || regionDim(t)
          return (
            <circle key={t.id} cx={x(sx)} cy={y(sy)} r={6}
              className={`mark${muted ? ' muted' : ''}${regionDim(t) ? ' dim' : ''}`}
              fill={t.expansion ? 'var(--ground)' : b.color} stroke={t.expansion ? b.color : 'var(--ground)'}
              strokeWidth={t.expansion ? 1.8 : 0.8}
              onMouseEnter={interactive ? () => dispatch({ type: 'hover', id: t.id }) : undefined}
              onMouseLeave={interactive ? () => dispatch({ type: 'hover', id: null }) : undefined}
              onClick={interactive ? () => dispatch({ type: 'select', id: t.id }) : undefined}>
              <title>{`${t.name} (${t.league}): ${sy}, ${b.label}`}</title>
            </circle>
          )
        })}
        {hovered && hovered.t.id !== selected?.t.id && (
          <circle cx={x(hovered.sx)} cy={y(hovered.sy)} r={9} className="hover-ring" />
        )}
        {selected && (
          <g className="selected-mark">
            <circle cx={x(selected.sx)} cy={y(selected.sy)} r={10} className="ring" />
            <text x={x(selected.sx) + (selected.sx > 80 ? -14 : 14)} y={y(selected.sy) + (selected.sy > 88 ? 18 : 0)} dominantBaseline="central"
              textAnchor={selected.sx > 80 ? 'end' : 'start'} className="direct-label">{selected.t.name}</text>
          </g>
        )}
      </svg>
      {hovered && (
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
