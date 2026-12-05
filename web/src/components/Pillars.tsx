// "Why 95?": what moves the score, biggest first. Bars grow right (doom colour) when a factor pushes doom up and left
// (safe colour) when it pulls doom down; both sides are labelled. The bars sum to the score. A pillar this league does
// not measure shows "n/a", never 0. Fixed track -2..+2; longer bars are clipped and marked with an arrow.
import { BANDS } from '../config'
import { copy } from '../copy'
import type { Team } from '../model'
import { useStore } from '../store'
import { reasons } from '../teamFacts'

const LIM = 2
const pct = (v: number) => (Math.min(LIM, Math.abs(v)) / LIM) * 50 // 0..50 (% of the track)
const DOOM = BANDS[BANDS.length - 1].color
const SAFE = BANDS[0].color

export function WhyBars({ team }: { team: Team }) {
  const { model } = useStore()
  const shown = reasons(model, team)
  const zero = model.drives(team).filter((d) => d[1] === 0)
  const na = model.drives(team).filter((d) => d[1] === null)
  const s = model.score(team)
  return (
    <div className="pillars" role="table" aria-label={s === null ? undefined : copy.whyHeading(s)}>
      <div className="pillar-axis" aria-hidden="true">
        <span />
        <span className="axis-labels"><span className="safe-ink">{copy.pullsDown}</span><span className="doom-ink">{copy.pushesUp}</span></span>
      </div>
      {shown.map(({ pillar, value }) => (
        <div className="pillar-row" role="row" key={pillar}>
          <span role="rowheader">{pillar}</span>
          <span className="track" role="cell" aria-label={value > 0 ? copy.up : copy.down}>
            <span className="zero" />
            <span className="bar" style={{ left: value > 0 ? '50%' : `${50 - pct(value)}%`, width: `${pct(value)}%`, background: value > 0 ? DOOM : SAFE }} />
            {Math.abs(value) > LIM && <span className={`clip ${value > 0 ? 'right' : 'left'}`}>{value > 0 ? '›' : '‹'}</span>}
          </span>
        </div>
      ))}
      {zero.map(([p]) => (
        <div className="pillar-row" role="row" key={p}>
          <span role="rowheader">{p}</span>
          <span className="track" role="cell" aria-label="no effect"><span className="zero" /></span>
        </div>
      ))}
      {na.map(([p]) => (
        <div className="pillar-row na" role="row" key={p}>
          <span role="rowheader">{p}</span>
          <span role="cell" title={copy.naTooltip}>{copy.na}</span>
        </div>
      ))}
      {s !== null && <div className="pillar-sum">{copy.sumLabel(s)}</div>}
    </div>
  )
}
