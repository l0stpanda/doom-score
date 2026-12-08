// Small shared marks: TeamMark (logo on a disc, ringed by doom band), ScoreBadge.
// The ring, not the logo, shows doom: band colour when scored, neutral gray when not, dashed for expansion teams.
// The disc stays light in both themes so dark logos stay visible. Teams without a logo show their monogram instead.
import { NEUTRAL } from '../config'
import { copy } from '../copy'
import type { Team } from '../model'
import { useStore } from '../store'

interface MarkProps {
  team: Team
  size: number
}

/** The mark inside an existing <svg>, centred on (0, 0). */
export function TeamMarkG({ team, size, ring = 2 }: MarkProps & { ring?: number }) {
  const { model } = useStore()
  const s = model.score(team)
  const r = size / 2 - ring / 2
  const img = size * 0.7 // as big as the disc allows: a square logo's corners still clear the ring
  return (
    <g className="team-mark">
      <circle r={r} fill="var(--disc)" stroke={s === null ? NEUTRAL : model.band(s).color} strokeWidth={ring}
        strokeDasharray={team.expansion ? `${ring * 1.6} ${ring}` : undefined} />
      {team.logo ? (
        <image href={team.logo} x={-img / 2} y={-img / 2} width={img} height={img} preserveAspectRatio="xMidYMid meet" />
      ) : (
        <text textAnchor="middle" dominantBaseline="central" fontSize={size * (team.monogram.length > 3 ? 0.22 : 0.28)}
          fontWeight="700" fill="var(--disc-ink)">
          {team.monogram}
        </text>
      )}
    </g>
  )
}

/** The mark as an inline element (lists, drawer, header). */
export function TeamMark({ team, size }: MarkProps) {
  return (
    <svg className="team-mark-svg" style={{ width: size, height: size }} viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`}
      aria-hidden="true">
      <TeamMarkG team={team} size={size} />
    </svg>
  )
}

export function ScoreBadge({ team, large = false }: { team: Team; large?: boolean }) {
  const { model } = useStore()
  const s = model.score(team)
  if (s === null) {
    const msg = model.horizon === '3yr' && team.row ? copy.noThreeSeason : copy.notScored
    return <span className="score-badge none">{msg}</span>
  }
  const b = model.band(s)
  return (
    <span className={`score-badge${large ? ' large' : ''}`}>
      <span className="score-num" style={{ color: `var(--band-${b.key}-ink)` }}>{s}</span>
      <span className="band-chip" style={{ background: b.color }} aria-hidden="true" />
      <span className="band-label">{b.label}</span>
    </span>
  )
}
