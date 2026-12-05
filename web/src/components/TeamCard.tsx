// The team card: a side panel (~380px) over the stage on desktop, a half-height bottom sheet on phones.
// Holds the full TeamPanel plus Prev / Next (visible teams by band, then name), "Make this my team" and "Full page".
// Esc closes; arrow keys step Prev / Next. Opening and closing use the View Transitions API where available.
import { useEffect, useRef } from 'react'
import { copy } from '../copy'
import { useShowHint } from '../hooks'
import type { Team } from '../model'
import { useStore } from '../store'
import { withTransition } from '../transition'
import { TeamPanel } from './TeamPanel'

export function TeamCard({ teams }: { teams: Team[] }) {
  const { model, sel, dispatch } = useStore()
  const team = sel.selected ? model.byId.get(sel.selected) : undefined
  const order = [...teams].sort(model.bandOrder)
  const i = team ? order.findIndex((t) => t.id === team.id) : -1
  const go = (d: number) => {
    if (order.length === 0) return
    const j = i < 0 ? 0 : (i + d + order.length) % order.length
    dispatch({ type: 'select', id: order[j].id })
  }
  const close = () => withTransition(() => dispatch({ type: 'select', id: null }))

  // first card: point at the bars that add up to the score
  const box = useRef<HTMLElement>(null)
  const showHint = useShowHint()
  const teamId = team?.id
  useEffect(() => {
    if (teamId) showHint('card', box.current?.querySelector('.pillars'))
  }, [teamId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!team) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return
      if (e.key === 'Escape') close()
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

  if (!team) return null
  return (
    <aside className="team-card" aria-label={team.name} ref={box}>
      <nav className="card-nav">
        <button type="button" onClick={() => go(-1)} aria-label={copy.prev}>‹</button>
        <button type="button" onClick={() => go(1)} aria-label={copy.next}>›</button>
        <a href={`/team/${encodeURIComponent(team.id)}`}>{copy.fullPage}</a>
        {sel.yourTeam === team.id ? (
          <span className="muted">{copy.isMine}</span>
        ) : (
          <button type="button" className="link" onClick={() => dispatch({ type: 'yourTeam', id: team.id })}>{copy.makeMine}</button>
        )}
        <button type="button" className="close" onClick={close} aria-label={copy.close}>×</button>
      </nav>
      <TeamPanel team={team} />
    </aside>
  )
}
