// PillarDrive: what moved the score (sums to the score). PillarStand: where the team stands vs its league.
// Fixed track -2..+2 SD; values beyond are clamped and marked with an arrow. Null pillar = "n/a", no bar, no zero.
import { BANDS, type Pillar } from '../config'
import { copy } from '../copy'
import type { Team } from '../model'
import { useStore } from '../store'

const LIM = 2
const pct = (v: number) => (Math.max(-LIM, Math.min(LIM, v)) / LIM) * 50 // -50..+50 (% of half-width)
const DOOM = BANDS[BANDS.length - 1].color
const SAFE = BANDS[0].color

export function PillarDrive({ team }: { team: Team }) {
  const { model } = useStore()
  const vals = model.drives(team)
  const shown = (vals.filter((v) => v[1] !== null) as [Pillar, number][]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
  const na = vals.filter((v) => v[1] === null)
  const s = model.score(team)
  return (
    <div className="pillars" role="table" aria-label="What moves the doom score">
      <div className="pillar-axis" aria-hidden="true"><span /><span className="axis-labels"><span /><span>{copy.driveAxis}</span></span><span /></div>
      {shown.map(([p, v]) => {
        const w = Math.abs(pct(v))
        return (
          <div className="pillar-row" role="row" key={p}>
            <span role="rowheader">{p}</span>
            <span className="track" role="cell" aria-label={`${v > 0 ? 'pushes toward doom' : 'pulls away from doom'}`}>
              <span className="zero" />
              <span className="bar" style={{ left: v >= 0 ? '50%' : `${50 - w}%`, width: `${w}%`, background: v >= 0 ? DOOM : SAFE }} />
              {Math.abs(v) > LIM && <span className={`clip ${v > 0 ? 'right' : 'left'}`}>{v > 0 ? '›' : '‹'}</span>}
            </span>
            <span className="val" role="cell" />
          </div>
        )
      })}
      {na.map(([p]) => (
        <div className="pillar-row na" role="row" key={p}>
          <span role="rowheader">{p}</span>
          <span role="cell" title={copy.naTooltip}>{copy.na}</span>
          <span />
        </div>
      ))}
      {s !== null && <div className="pillar-sum">{copy.sumLabel(s)}</div>}
    </div>
  )
}

export function PillarStand({ team }: { team: Team }) {
  const { model } = useStore()
  const vals = model.stands(team)
  return (
    <div className="pillars stand" role="table" aria-label={copy.standHeading(team.name)}>
      <div className="pillar-axis" aria-hidden="true">
        <span />
        <span className="axis-labels"><span>{copy.standLeft}</span><span>{copy.stripTick}</span><span>{copy.standRight}</span></span>
        <span />
      </div>
      {vals.map(([p, v]) => (
        <div className={`pillar-row${v === null ? ' na' : ''}`} role="row" key={p}>
          <span role="rowheader">{p}</span>
          {v === null ? (
            <span role="cell" title={copy.naTooltip}>{copy.na}</span>
          ) : (
            <span className="track" role="cell">
              <span className="zero" />
              <span className="dot" style={{ left: `${50 + pct(v)}%`, background: v >= 0 ? DOOM : SAFE }} />
              {Math.abs(v) > LIM && <span className={`clip ${v > 0 ? 'right' : 'left'}`}>{v > 0 ? '›' : '‹'}</span>}
            </span>
          )}
          <span />
        </div>
      ))}
    </div>
  )
}
