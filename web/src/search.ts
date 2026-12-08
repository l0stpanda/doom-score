// The team matcher shared by the search box (its list) and the stage (highlighting matches as you type).
import type { Team } from './model'

/** Lower case, accents dropped, so "montreal" finds "Montréal". */
export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Does the team's name, city or monogram contain the (already normalised) query? */
export const matchesQuery = (t: Team, n: string) => [t.name, t.city ?? '', t.monogram].some((f) => norm(f).includes(n))
