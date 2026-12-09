// "Why 95?": what moves the score, biggest first. Bars grow right (doom colour) when a factor pushes doom up and left
// (safe colour) when it pulls doom down; both sides are labelled. Contributions sum to the latent z, then map to the score. A pillar this league does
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
const signed = (value: number) => `${value > 0 ? '+' : ''}${value.toFixed(3)}`

/** Descriptive measured profile, deliberately separated from model contributions. */
export function TeamProfile({ team }: { team: Team }) {
  const { model } = useStore()
  const notes: Record<string, string> = {
    Rebuild: 'Completed draft selections and available experience proxies; not future picks owned.',
    Finances: team.league === 'NBA' ? 'Previous-season payroll resources and exposure; not current cap space.' :
      team.league === 'NFL' ? 'Dated cap projections and previous dead cap; not a complete contract ledger.' : 'Measured financial concepts available for this league.',
    Age: team.league === 'NFL' ? 'Offensive opportunity-weighted age and quarterback age, not the whole roster.' : 'Observed player age and youth exposure.',
    Continuity: 'Returning-player exposure, not the value of every roster transaction.',
    Contracts: 'No consistently measured contract exposure in this dataset.',
  }
  return <>
    <h2>Measured team profile</h2>
    <p className="muted">Available attributes compared within the league. This descriptive index is separate from how much the model uses each attribute. Lower values mean less pressure under the profile definitions.</p>
    <div className="pillars profile-bars" role="table" aria-label="Measured team profile">
      <div className="pillar-axis" aria-hidden="true"><span /><span className="axis-labels"><span>Less pressure</span><span>More pressure</span></span><span /></div>
      {model.stands(team).map(([pillar, value]) => <div className={`pillar-row${value === null ? ' na' : ''}`} role="row" key={pillar} title={notes[pillar]}>
        <span role="rowheader">{pillar}</span>
        {value === null ? <span role="cell">n/a — unmeasured</span> : <>
          <span className="track" role="cell" aria-label={`${pillar}: ${signed(value)} profile units`}>
            <span className="zero" />
            <span className="bar" style={{left: value > 0 ? '50%' : `${50-pct(value)}%`, width: `${pct(value)}%`, background: 'var(--muted-ink)'}} />
            {Math.abs(value) > LIM && <span className={`clip ${value > 0 ? 'right' : 'left'}`}>{value > 0 ? '›' : '‹'}</span>}
          </span><span className="pillar-value">{signed(value)}</span>
        </>}
      </div>)}
    </div>
    {['NBA', 'NFL'].includes(team.league) && <p className="muted profile-note">Rebuild uses completed draft selections. {notes.Finances} These are proxies, not a full roster or contract evaluation.</p>}
  </>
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
        <span className="axis-labels"><span className="safe-ink">{copy.pullsDown}</span><span className="doom-ink">{copy.pushesUp}</span></span><span />
      </div>
      {shown.map(({ pillar, value }) => (
        <div className="pillar-row" role="row" key={pillar}>
          <span role="rowheader">{pillar}</span>
          <span className="track" role="cell" aria-label={`${value > 0 ? copy.up : copy.down}: ${signed(value)} z units`}>
            <span className="zero" />
            <span className="bar" style={{ left: value > 0 ? '50%' : `${50 - pct(value)}%`, width: `${pct(value)}%`, background: value > 0 ? DOOM : SAFE }} />
            {Math.abs(value) > LIM && <span className={`clip ${value > 0 ? 'right' : 'left'}`}>{value > 0 ? '›' : '‹'}</span>}
          </span>
          <span className="pillar-value">{signed(value)}</span>
        </div>
      ))}
      {zero.map(([p]) => (
        <div className="pillar-row" role="row" key={p}>
          <span role="rowheader">{p}</span>
          <span className="track" role="cell" aria-label="no effect"><span className="zero" /></span>
          <span className="pillar-value">0.000</span>
        </div>
      ))}
      {na.map(([p]) => (
        <div className="pillar-row na" role="row" key={p}>
          <span role="rowheader">{p}</span>
          <span role="cell" title={copy.naTooltip}>{copy.na}</span>
        </div>
      ))}
      {s !== null && <div className="pillar-sum">{copy.sumLabel(s)}</div>}
      <p className="muted contribution-note">Values are contributions in standardized forecast units (z). Their sum is converted to the score. Fixed ±2 scale; arrows mark clipped bars. Tiny values may round to 0.000.</p>
    </div>
  )
}
