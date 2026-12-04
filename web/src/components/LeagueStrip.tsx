// Every scored team in one league on a fixed 1-100 line; overlapping marks stack upward (small beeswarm).
// Marks are team logos ringed by band (TeamMarkG). Drawn at the measured width so marks keep their pixel size.
import { MARK } from '../config'
import { scaleLinear } from 'd3-scale'
import { copy } from '../copy'
import { useWidth } from '../hooks'
import type { Team } from '../model'
import { useStore } from '../store'
import { TeamMarkG } from './marks'

interface Props { league: string; focus: Team | null; mini?: boolean; onPick?: (t: Team) => void }

export function LeagueStrip({ league, focus, mini = false, onPick }: Props) {
  const { model, sel, dispatch } = useStore()
  const [box, W] = useWidth<HTMLDivElement>(600)
  const size = mini ? 16 : MARK.chart
  const r = size / 2
  const pad = r + 4
  const x = scaleLinear().domain([1, 100]).range([pad, W - pad])
  const dots = model.teams
    .filter((t) => t.league === league && model.score(t) !== null)
    .map((t) => ({ t, s: model.score(t)! }))
    .sort((a, b) => a.s - b.s)
  // stack: lowest level where the mark doesn't touch a mark already placed on that level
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
  const H = base + (mini ? 22 : 40)
  const focusDot = dots.find((d) => d.t.id === focus?.id)
  const levelOf = (id: string) => levels[dots.findIndex((d) => d.t.id === id)]
  return (
    <div className="league-strip" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img"
        aria-label={`${league} doom scores on a 1 to 100 line; 50 is league average`}>
        <line x1={x(1)} x2={x(100)} y1={base + r + 3} y2={base + r + 3} className="axis" />
        <line x1={x(50)} x2={x(50)} y1={mini ? 2 : 14} y2={base + r + 7} className="fifty" />
        {!mini && <text x={x(50)} y={10} className="tick-label" textAnchor="middle">{copy.stripTick}</text>}
        {[1, 50, 100].map((v) => (
          <text key={v} x={x(v)} y={base + r + 17} className="tick-label" textAnchor="middle">{v}</text>
        ))}
        {dots.map((d, i) => (
          <g key={d.t.id} className="dot" style={{ transform: `translate(${x(d.s)}px, ${base - levels[i] * (2 * r + 1)}px)` }}
            onMouseEnter={() => dispatch({ type: 'hover', id: d.t.id })}
            onMouseLeave={() => dispatch({ type: 'hover', id: null })}
            onClick={() => (onPick ? onPick(d.t) : dispatch({ type: 'select', id: d.t.id }))}>
            <title>{`${d.t.name}: ${d.s}, ${model.band(d.s).label}`}</title>
            <TeamMarkG team={d.t} size={size} />
            {sel.hovered === d.t.id && <circle r={r + 3} className="hover-ring" />}
          </g>
        ))}
        {focusDot && (
          <g transform={`translate(${x(focusDot.s)} ${base - levelOf(focusDot.t.id) * (2 * r + 1)})`} pointerEvents="none">
            <TeamMarkG team={focusDot.t} size={size + (mini ? 6 : 12)} />
            <circle r={r + (mini ? 6 : 10)} className="ring" />
          </g>
        )}
        {focusDot && !mini && (
          <text x={x(focusDot.s)} y={base + r + 33} textAnchor="middle" className="direct-label">{focusDot.t.name}</text>
        )}
      </svg>
    </div>
  )
}
