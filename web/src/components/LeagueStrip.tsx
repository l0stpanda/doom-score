// Every scored team in one league on a fixed 1-100 line; overlapping dots stack upward (small beeswarm).
import { scaleLinear } from 'd3-scale'
import { copy } from '../copy'
import type { Team } from '../model'
import { useStore } from '../store'

interface Props { league: string; focus: Team | null; mini?: boolean; onPick?: (t: Team) => void }

export function LeagueStrip({ league, focus, mini = false, onPick }: Props) {
  const { model, sel, dispatch } = useStore()
  const W = 600
  const r = mini ? 4 : 6
  const pad = 16
  const x = scaleLinear().domain([1, 100]).range([pad, W - pad])
  const dots = model.teams
    .filter((t) => t.league === league && model.score(t) !== null)
    .map((t) => ({ t, s: model.score(t)! }))
    .sort((a, b) => a.s - b.s)
  // stack: lowest level where the dot doesn't touch a dot already placed on that level
  const placed: { cx: number; level: number }[] = []
  const levels = dots.map((d) => {
    const cx = x(d.s)
    let level = 0
    while (placed.some((p) => p.level === level && Math.abs(p.cx - cx) < 2 * r + 1)) level++
    placed.push({ cx, level })
    return level
  })
  const maxLevel = Math.max(0, ...levels)
  const base = maxLevel * (2 * r + 1) + r + (mini ? 6 : 26)
  const H = base + (mini ? 16 : 30)
  return (
    <svg className="league-strip" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`${league} doom scores on a 1 to 100 line; 50 is league average`}>
      <line x1={x(1)} x2={x(100)} y1={base + r + 2} y2={base + r + 2} className="axis" />
      <line x1={x(50)} x2={x(50)} y1={mini ? 2 : 14} y2={base + r + 6} className="fifty" />
      {!mini && <text x={x(50)} y={10} className="tick-label" textAnchor="middle">{copy.stripTick}</text>}
      {[1, 50, 100].map((v) => (
        <text key={v} x={x(v)} y={base + r + 16} className="tick-label" textAnchor="middle">{v}</text>
      ))}
      {dots.map((d, i) => {
        const isFocus = focus?.id === d.t.id
        const cy = base - levels[i] * (2 * r + 1)
        const b = model.band(d.s)
        return (
          <g key={d.t.id} className="mark" onMouseEnter={() => dispatch({ type: 'hover', id: d.t.id })}
            onMouseLeave={() => dispatch({ type: 'hover', id: null })}
            onClick={() => (onPick ? onPick(d.t) : dispatch({ type: 'select', id: d.t.id }))}>
            <title>{`${d.t.name}: ${d.s}, ${b.label}`}</title>
            <circle cx={x(d.s)} cy={cy} r={isFocus ? r + 3 : r}
              fill={d.t.expansion ? 'var(--ground)' : b.color} stroke={d.t.expansion ? b.color : 'none'} strokeWidth={1.5}
              className={sel.hovered === d.t.id ? 'hovered' : undefined} />
            {isFocus && <circle cx={x(d.s)} cy={cy} r={r + 5} className="ring" />}
          </g>
        )
      })}
      {focus && model.score(focus) !== null && !mini && (
        <text x={x(model.score(focus)!)} y={base + r + 28} textAnchor="middle" className="direct-label">{focus.name}</text>
      )}
    </svg>
  )
}
