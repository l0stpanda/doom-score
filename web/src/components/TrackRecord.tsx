// "Have we been right about them?": our call each past season (light line) against what happened (grey line), with
// the 50 line dashed, and how many calls landed on the right side of 50. Needs three or more checked seasons.
import { copy } from '../copy'
import type { Team } from '../model'
import { useStore } from '../store'
import { trackRecord } from '../teamFacts'

export function TrackRecord({ team, mini = false }: { team: Team; mini?: boolean }) {
  const { model } = useStore()
  const history = model.historyOf(team).filter((h) => h.predicted !== null)
  const { checked, right } = trackRecord(history)
  if (checked.length < 3) return mini ? null : <p className="muted">{copy.noTrack}</p>
  const W = mini ? 200 : 600
  const H = mini ? 44 : 140
  const x = (i: number) => ((i / Math.max(1, history.length - 1)) * W).toFixed(1)
  const y = (v: number) => (H - (v / 100) * H).toFixed(1)
  const line = (pick: 'predicted' | 'actual') =>
    history.flatMap((h, i) => (h[pick] === null ? [] : [`${x(i)},${y(h[pick]!)}`])).join(' ')
  return (
    <figure className={`track-record${mini ? ' mini' : ''}`}>
      <svg viewBox={`-2 -2 ${W + 4} ${H + 4}`} width={mini ? W : undefined} height={mini ? H : undefined} aria-hidden="true">
        <line x1={0} x2={W} y1={y(50)} y2={y(50)} className="fifty" />
        <polyline points={line('actual')} className="actual" />
        <polyline points={line('predicted')} className="predicted" />
      </svg>
      <figcaption>
        {copy.rightCalls(right, checked.length)}
        {!mini && (
          <>
            <br />
            <span className="muted">{copy.trackCaption} · {history[0].season} to {history[history.length - 1].season}</span>
          </>
        )}
      </figcaption>
    </figure>
  )
}
