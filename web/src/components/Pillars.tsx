// "Why 95?": what moves the score, biggest first. Bars grow right (doom colour) when a factor pushes doom up and left
// (safe colour) when it pulls doom down. Contributions combine before conversion to the displayed score.
// A common comparison scale is supplied by the team page; unavailable pillars stay n/a.
import { useId, useRef, useState } from 'react'
import { BANDS, type Pillar } from '../config'
import { copy } from '../copy'
import type { Team } from '../model'
import { useStore } from '../store'
import { reasons } from '../teamFacts'
import { pillarEffect, pillarHelp } from '../pillarHelp'
import { contributionLabel, smallerContributionLimit, STANDARD_CONTRIBUTION_LIMIT } from '../contributionScale'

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

export function WhyBars({ team, limit = STANDARD_CONTRIBUTION_LIMIT, magnified = false, canMagnify = false, onToggle, comparing = false, smallerLimit }: {
  team: Team; limit?: number; magnified?: boolean; canMagnify?: boolean; onToggle?: () => void; comparing?: boolean; smallerLimit?: number
}) {
  const { model } = useStore()
  const [inspectSmall, setInspectSmall] = useState(false)
  const detailId = useId()
  const shown = reasons(model, team)
  const detailLimit = smallerLimit ?? smallerContributionLimit(model, [team])
  const zero = model.drives(team).filter((d) => d[1] === 0)
  const na = model.drives(team).filter((d) => d[1] === null)
  const s = model.score(team)
  const pct = (value: number) => 50 * Math.min(limit, Math.abs(value)) / limit
  const tick = (value: number) => Number(value.toPrecision(3)).toString()
  return (
    <div className="contribution-chart">
    {onToggle && <div className="contribution-controls">
      {(canMagnify || magnified) && <button type="button" className="chip" onClick={onToggle} aria-pressed={magnified}>
        {magnified ? 'Use standard scale' : 'Magnify small effects'}
      </button>}
      <span className="muted">{magnified ? `Magnified ${(STANDARD_CONTRIBUTION_LIMIT / limit).toLocaleString('en-US', {maximumFractionDigits:1})}×` : 'Standard scale'}{comparing ? ' · Shared across compared teams' : ''}</span>
    </div>}
    {magnified && <p className="magnification-note">Magnified to show small effects. Bar lengths use the labeled scale below; the values and score are unchanged.</p>}
    <div className="pillars contribution-bars" role="table" data-scale-limit={limit} aria-label={s === null ? undefined : copy.whyHeading(s)}>
      <div className="pillar-axis" aria-hidden="true">
        <span />
        <span className="axis-labels"><span className="safe-ink">{copy.pullsDown}</span><span className="doom-ink">{copy.pushesUp}</span></span>
        <span className="effect-value">Effect</span>
      </div>
      <div className="pillar-axis effect-ticks" aria-hidden="true"><span /><span className="effect-axis-labels"><span>−{tick(limit)}</span><span>0</span><span>+{tick(limit)}</span></span><span /></div>
      {shown.map(({ pillar, value }) => (
        <div className="pillar-row" role="row" key={pillar}>
          <PillarLabel team={team} pillar={pillar} value={value} />
          <span className="track" role="cell" aria-label={value > 0 ? copy.up : copy.down}>
            <span className="zero" />
            <span className="bar" style={{ left: value > 0 ? '50%' : `${50 - pct(value)}%`, width: `${pct(value)}%`, background: value > 0 ? DOOM : SAFE }} />
            {Math.abs(value) > limit && <span className={`clip ${value > 0 ? 'right' : 'left'}`}>{value > 0 ? '›' : '‹'}</span>}
          </span>
          <span className="effect-value" role="cell">{contributionLabel(value)}</span>
        </div>
      ))}
      {zero.map(([p]) => (
        <div className="pillar-row" role="row" key={p}>
          <PillarLabel team={team} pillar={p} value={0} />
          <span className="track" role="cell" aria-label="no effect"><span className="zero" /></span>
          <span className="effect-value" role="cell">0.0000</span>
        </div>
      ))}
      {na.map(([p]) => (
        <div className="pillar-row na" role="row" key={p}>
          <PillarLabel team={team} pillar={p} value={null} />
          <span className="effect-na" role="cell" title={copy.naTooltip}>{copy.na}</span>
        </div>
      ))}
      {s !== null && <div className="pillar-sum">{copy.sumLabel(s)}</div>}
    </div>
    <p className="contribution-units muted">Effects are standardized model contributions, not Doom Score points. Positive pushes doom up; negative pulls it down. Tiny nonzero effects are labeled rather than rounded to zero.</p>
    {shown.length > 1 && <div className="smaller-effects">
      <button type="button" className="chip" aria-expanded={inspectSmall} aria-controls={detailId} onClick={() => setInspectSmall(!inspectSmall)}>
        {inspectSmall ? 'Hide smaller effects' : 'Inspect smaller effects'}
      </button>
      {inspectSmall && <section id={detailId} className="smaller-effects-detail" aria-label="Smaller effects detail">
        <h3>Smaller effects · separate scale</h3>
        <p className="magnification-note">Largest effect omitted here: <strong>{shown[0].pillar} {contributionLabel(shown[0].value)}</strong>. It remains in the full chart above. Compare bar lengths within this view, not with the full chart.</p>
        <p className="muted detail-scale">Scale: −{tick(detailLimit)} to +{tick(detailLimit)}{comparing ? ' · Shared across compared teams' : ''}. Only remaining nonzero effects are shown.</p>
        <div className="pillars contribution-bars smaller-effects-bars" role="table" aria-label={`Smaller effects for ${team.name}`} data-scale-limit={detailLimit}>
          <div className="pillar-axis" aria-hidden="true"><span /><span className="axis-labels"><span className="safe-ink">{copy.pullsDown}</span><span className="doom-ink">{copy.pushesUp}</span></span><span className="effect-value">Effect</span></div>
          <div className="pillar-axis effect-ticks" aria-hidden="true"><span /><span className="effect-axis-labels"><span>−{tick(detailLimit)}</span><span>0</span><span>+{tick(detailLimit)}</span></span><span /></div>
          {shown.slice(1).map(({ pillar, value }) => {
            const width = 50 * Math.abs(value) / detailLimit
            return <div className="pillar-row" role="row" key={pillar}>
              <PillarLabel team={team} pillar={pillar} value={value} />
              <span className="track" role="cell" aria-label={value > 0 ? copy.up : copy.down}><span className="zero" /><span className="bar" style={{left: value > 0 ? '50%' : `${50 - width}%`, width: `${width}%`, background: value > 0 ? DOOM : SAFE}} /></span>
              <span className="effect-value" role="cell">{contributionLabel(value)}</span>
            </div>
          })}
        </div>
        <p className="contribution-units muted">This is a detail view, not a separate score calculation. Contributions and the Doom Score are unchanged.</p>
      </section>}
    </div>}
    </div>
  )
}
