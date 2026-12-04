// Combobox over all teams (scored or not): matches name, city and monogram.
import { useId, useMemo, useState } from 'react'
import { copy } from '../copy'
import type { Team } from '../model'
import { useStore } from '../store'
import { Monogram } from './marks'

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

interface Props {
  onPick?: (t: Team) => void
  league?: string | null // with an empty query, list this league's teams
  large?: boolean
}

export function Search({ onPick, league = null, large = false }: Props) {
  const { model, dispatch } = useStore()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const listId = useId()
  const matches = useMemo(() => {
    const n = norm(q.trim())
    if (!n) return league ? model.teams.filter((t) => t.league === league).sort((a, b) => a.name.localeCompare(b.name)) : []
    return model.teams
      .filter((t) => !league || t.league === league)
      .filter((t) => [t.name, t.city ?? '', t.monogram].some((f) => norm(f).includes(n)))
      .sort((a, b) => Number(!norm(a.name).startsWith(n)) - Number(!norm(b.name).startsWith(n)) || a.name.localeCompare(b.name))
      .slice(0, 8)
  }, [q, model, league])
  const pick = (t: Team) => {
    dispatch({ type: 'select', id: t.id })
    dispatch({ type: 'yourTeam', id: t.id })
    setQ('')
    onPick?.(t)
  }
  const open = matches.length > 0
  return (
    <div className={`search${large ? ' large' : ''}`}>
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
              <Monogram team={t} size={20} /> {t.name} <span className="muted">{t.league}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
