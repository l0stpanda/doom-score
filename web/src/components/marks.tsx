// Small shared marks: Monogram, ScoreBadge.
import { copy } from '../copy'
import type { Team } from '../model'
import { useStore } from '../store'

export function Monogram({ team, size = 32 }: { team: Team; size?: number }) {
  // neutral: colour is reserved for doom; expansion teams get a dashed outline
  return (
    <svg className="monogram" style={{ width: size, height: size }} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="15" fill="none" stroke="currentColor" strokeWidth="1.2"
        strokeDasharray={team.expansion ? '3 2' : undefined} />
      <text x="16" y="16" textAnchor="middle" dominantBaseline="central" fontSize={team.monogram.length > 3 ? 8 : 10}
        fontWeight="600" fill="currentColor">
        {team.monogram}
      </text>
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
