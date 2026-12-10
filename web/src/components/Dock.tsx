// The team panel: a band along the bottom of the stage (the click step between the hover line and the team page).
// It slides up once when a team is picked and down when closed; picking other teams only swaps what is inside, so
// clicking through many teams moves nothing else. The stage keeps the space above it (Arena reserves the preview height as an
// inset: the chart squeezes up, the map camera frames the area above). Left to right: who and how doomed, why, how past
// calls turned out, then Prev / Next, Compare, Full page and close. Esc closes; arrow keys step Prev / Next.
import { useEffect, useRef, useState } from 'react'
import { DOCK_H, MARK } from '../config'
import { copy } from '../copy'
import { useShowHint } from '../hooks'
import type { Team } from '../model'
import { useStore } from '../store'
import { reasons } from '../teamFacts'
import { ZOOM_MS } from '../transition'
import { TeamMark } from './marks'
import { TrackRecord } from './TrackRecord'

const reduceDelay = () => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : ZOOM_MS + 20)
const typing = (t: EventTarget | null) => t instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)

/** Most recent available observed season, with snapshot timing. */
function Meta({ team }: { team: Team }) {
  const { model } = useStore()
  const win = model.winPct(team)
  return (
    <p className="muted">
      {team.league}
      {win !== null && ` · ${win.toFixed(3).replace(/^0/, '')} ${model.recordMetric(team)}`}
      <span className="dock-record-context"><br />{model.recordContext(team)}</span>
    </p>
  )
}

function DockBody({ team }: { team: Team }) {
  const { model } = useStore()
  const s = model.score(team)
  const top = reasons(model, team)
  const q = model.quadrant(team)
  return (
    <div className="dock-body" id="team-preview-details" tabIndex={0} role="region" aria-label="Team preview details">
      <div className="dock-left">
        <div className="dock-who tp-head">
          <TeamMark team={team} size={MARK.header - 16} />
          <div>
            <h2>{team.name}</h2>
            <Meta team={team} />
          </div>
        </div>
        {s !== null && (
          <div className="dock-score">
            <span className="score-num">{s}</span>
            <span>
              <span className="band-word" style={{ color: `var(--band-${model.band(s).key}-ink)` }}>{model.band(s).label}</span>
              <a className="score-help-link" href="/how-it-works#doom-score">{copy.scoreMeaning}</a>
              {model.band(s).key === 'average'
                ? <span className="quadrant">{copy.nearAverageOutlook}</span>
                : q && <span className="quadrant">{model.quadrantName(team)}</span>}
            </span>
          </div>
        )}
      </div>
      {s === null ? (
        <p className="dock-why muted">{copy.notScored}</p>
      ) : (
        <>
          <div className="dock-why">
            {top.length > 0 && <p>{copy.why(top[0].pillar, top[0].value > 0)}</p>}
            <ul className="reason-chips" aria-label={copy.whyHeading(s)}>
              {top.slice(0, 3).map((r) => (
                <li key={r.pillar} className="chip" aria-label={`${r.pillar} ${r.value > 0 ? copy.up : copy.down}`}>
                  <span aria-hidden="true" className={r.value > 0 ? 'doom-ink' : 'safe-ink'}>{r.value > 0 ? '↑' : '↓'}</span> {r.pillar}
                </li>
              ))}
            </ul>
          </div>
          <div className="dock-record"><TrackRecord team={team} mini /></div>
        </>
      )}
    </div>
  )
}

export function Dock({ teams, open, height = DOCK_H, expanded = false, onToggle }: { teams: Team[]; open: boolean; height?: number; expanded?: boolean; onToggle?: () => void }) {
  const { model, sel, dispatch } = useStore()
  const team = sel.selected ? model.byId.get(sel.selected) : undefined
  const order = [...teams].sort(model.bandOrder)
  const i = team ? order.findIndex((t) => t.id === team.id) : -1
  const go = (d: number) => {
    if (order.length === 0) return
    const j = i < 0 ? 0 : (i + d + order.length) % order.length
    dispatch({ type: 'select', id: order[j].id })
  }
  const close = () => {
    if (expanded) onToggle?.()
    dispatch({ type: 'select', id: null })
  }

  // keep the last team on show while the panel slides away
  const [last, setLast] = useState<Team | undefined>(team)
  if (team && team !== last) setLast(team)
  useEffect(() => {
    if (open || !last) return
    const t = window.setTimeout(() => setLast(undefined), 400)
    return () => window.clearTimeout(t)
  }, [open, last])

  // first panel: say what else there is
  const box = useRef<HTMLElement>(null)
  const showHint = useShowHint()
  const teamId = team?.id
  useEffect(() => {
    if (!teamId) return
    // once the panel has slid up, so the hint is placed by where it ends up
    const t = window.setTimeout(() => showHint('card', box.current?.querySelector('.dock-full')), reduceDelay())
    return () => window.clearTimeout(t)
  }, [teamId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!team) return
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target)) return
      if (e.key === 'Escape') close()
      else if (e.target instanceof HTMLElement && e.target.closest('.dock-body')) return
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        go(1)
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        go(-1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!team || !open) {
    return last && !team ? (
      <div className="dock closing" data-expanded={expanded} style={{ height }} aria-hidden="true" inert>
        <DockBody team={last} />
      </div>
    ) : null
  }
  const page = `/team/${encodeURIComponent(team.id)}`
  return (
    <aside className="dock" data-expanded={expanded} aria-label={team.name} ref={box} style={{ height }}>
      <DockBody key={team.id} team={team} />
      <nav className="dock-nav">
        <span className="dock-step">
          <span className="dock-step-btns">
            <button type="button" onClick={() => go(-1)} aria-label={copy.prev} aria-describedby="dock-step-order">‹</button>
            <button type="button" onClick={() => go(1)} aria-label={copy.next} aria-describedby="dock-step-order">›</button>
          </span>
          <span id="dock-step-order" className="dock-step-order">{copy.stepOrder}</span>
        </span>
        <a className="dock-full" href={page}>{copy.fullPage} →</a>
        {model.score(team) !== null && <a className="link dock-compare" href={`${page}?compare=1`}>{copy.compare}</a>}
        {onToggle && <button type="button" className="chip dock-toggle" aria-expanded={expanded} aria-controls="team-preview-details" onClick={onToggle}>{expanded ? 'Less' : 'Details'}</button>}
        <button type="button" className="close" onClick={close} aria-label={copy.close}>×</button>
      </nav>
    </aside>
  )
}
