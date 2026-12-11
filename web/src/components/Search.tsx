// Combobox over all teams (scored or not): matches name, city and monogram. With `highlight` (the home page's header
// search) every keystroke also goes to the store, so the stage lights up the teams that match as you type.
import { MARK } from '../config'
import { useEffect, useId, useMemo, useState } from 'react'
import { copy } from '../copy'
import type { Team } from '../model'
import { matchesQuery, norm } from '../search'
import { useStore } from '../store'
import { TeamMark } from './marks'

interface Props {
  onPick?: (t: Team) => void
  league?: string | null // with an empty query, list this league's teams
  large?: boolean
  highlight?: boolean // light up the matches on the stage as you type
}

export function Search({ onPick, league = null, large = false, highlight = false }: Props) {
  const { model, dispatch } = useStore()
  const [q, setQ] = useState('')
  useEffect(() => {
    if (highlight) dispatch({ type: 'query', q })
  }, [highlight, q, dispatch])
  // leaving the page (or turning highlighting off) clears the stage's highlight
  useEffect(() => () => { if (highlight) dispatch({ type: 'query', q: '' }) }, [highlight, dispatch])
  const [active, setActive] = useState(0)
  const listId = useId()
  const matches = useMemo(() => {
    const n = norm(q.trim())
    if (!n) return league ? model.teams.filter((t) => t.league === league).sort((a, b) => a.name.localeCompare(b.name)) : []
    return model.teams
      .filter((t) => !league || t.league === league)
      .filter((t) => matchesQuery(t, n))
      .sort((a, b) => Number(!norm(a.name).startsWith(n)) - Number(!norm(b.name).startsWith(n)) || a.name.localeCompare(b.name))
      .slice(0, 8)
  }, [q, model, league])
  // default: browse (open the drawer); the story passes its own onPick to set your team
  const pick = (t: Team) => {
    setQ('')
    if (onPick) onPick(t)
    else dispatch({ type: 'select', id: t.id })
  }
  const open = matches.length > 0
  return (
    <div className={`search${large ? ' large' : ''}`} data-tour={highlight ? 'search' : undefined}>
      <input type="search" role="combobox" aria-label={copy.searchLabel} placeholder={copy.searchPlaceholder}
        aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={open ? `${listId}-${active}` : undefined} value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setActive(0)
        }}
        onKeyDown={(e) => {
          if (!open) return
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % matches.length) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a - 1 + matches.length) % matches.length) }
          if (e.key === 'Enter') { e.preventDefault(); pick(matches[active]) }
          if (e.key === 'Escape') setQ('')
        }} />
      {open && (
        <ul id={listId} role="listbox" className="search-list">
          {matches.map((t, i) => (
            <li key={t.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(t) }}>
              <TeamMark team={t} size={MARK.list} /> {t.name} <span className="muted">{t.league}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
