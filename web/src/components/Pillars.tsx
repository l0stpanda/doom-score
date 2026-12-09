// "Why 95?": what moves the score, biggest first. Bars grow right (doom colour) when a factor pushes doom up and left
// (safe colour) when it pulls doom down; both sides are labelled. The bars sum to the score. A pillar this league does
// not measure shows "n/a", never 0. Fixed track -2..+2; longer bars are clipped and marked with an arrow.
import { useId, useRef, useState } from 'react'
import { BANDS, type Pillar } from '../config'
import { copy } from '../copy'
import type { Team } from '../model'
import { useStore } from '../store'
import { reasons } from '../teamFacts'
import { pillarEffect, pillarHelp } from '../pillarHelp'

const LIM = 2
const pct = (v: number) => (Math.min(LIM, Math.abs(v)) / LIM) * 50 // 0..50 (% of the track)
const DOOM = BANDS[BANDS.length - 1].color
const SAFE = BANDS[0].color

function PillarLabel({ team, pillar, value }: { team: Team; pillar: Pillar; value: number | null }) {
  const [open, setOpen] = useState(false)
  const [placement, setPlacement] = useState<'right' | 'left' | 'below'>('right')
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const show = () => {
    const bounds = button.current?.getBoundingClientRect()
    setPlacement(bounds && bounds.right + 308 > window.innerWidth - 16
      ? (bounds.left >= 324 ? 'left' : 'below') : 'right')
    setOpen(true)
  }
  return (
    <span role="rowheader" aria-label={pillar} className="pillar-help"
      onMouseEnter={show}
      onMouseLeave={() => { if (document.activeElement !== button.current) setOpen(false) }}>
      <button type="button" ref={button} className="pillar-help-trigger" aria-label={`About ${pillar}`}
        aria-describedby={open ? id : undefined}
        onFocus={show} onBlur={() => setOpen(false)} onClick={show}
        onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); setOpen(false) } }}>
        {pillar}<span aria-hidden="true" className="pillar-help-icon">ⓘ</span>
      </button>
      {open && <span id={id} role="tooltip" className={`pillar-help-tip ${placement}`}>
        <strong>{pillar} · {team.league}</strong>
        <span>{pillarHelp(team.league, pillar)}</span>
        <span>{pillarEffect(value)}</span>
        <span className="pillar-help-note">The bar shows model influence, not the raw measurement or a proven cause.</span>
      </span>}
    </span>
  )
}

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
          <PillarLabel team={team} pillar={pillar} value={value} />
          <span className="track" role="cell" aria-label={value > 0 ? copy.up : copy.down}>
            <span className="zero" />
            <span className="bar" style={{ left: value > 0 ? '50%' : `${50 - pct(value)}%`, width: `${pct(value)}%`, background: value > 0 ? DOOM : SAFE }} />
            {Math.abs(value) > LIM && <span className={`clip ${value > 0 ? 'right' : 'left'}`}>{value > 0 ? '›' : '‹'}</span>}
          </span>
        </div>
      ))}
      {zero.map(([p]) => (
        <div className="pillar-row" role="row" key={p}>
          <PillarLabel team={team} pillar={p} value={0} />
          <span className="track" role="cell" aria-label="no effect"><span className="zero" /></span>
        </div>
      ))}
      {na.map(([p]) => (
        <div className="pillar-row na" role="row" key={p}>
          <PillarLabel team={team} pillar={p} value={null} />
          <span role="cell" title={copy.naTooltip}>{copy.na}</span>
        </div>
      ))}
      {s !== null && <div className="pillar-sum">{copy.sumLabel(s)}</div>}
    </div>
  )
}
