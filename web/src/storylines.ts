// Storylines: guided presets in a row of chips. Each computes a set of teams from the data (no team or league names
// here), picks a mode and gets a one-line caption (copy.ts). Other teams dim while one is on.
import type { Model, Team } from './model'
import type { View } from './store'

export const STORY_IDS = ['fools-gold', 'better-days', 'most-doomed', 'safest', 'by-region'] as const
export type StoryId = (typeof STORY_IDS)[number]
export const isStoryId = (s: string | null): s is StoryId => s !== null && (STORY_IDS as readonly string[]).includes(s)

export const STORY_MODE: Record<StoryId, View> = {
  'fools-gold': 'chart',
  'better-days': 'chart',
  'most-doomed': 'chart',
  safest: 'chart',
  'by-region': 'map',
}

/** How many teams the two quadrant storylines highlight. */
export const QUADRANT_TOP = 8

/**
 * The teams a storyline highlights, among `teams` (the visible ones).
 * Quadrant storylines take the teams deepest into their corner: furthest from the diagonal that separates the two
 * corners, so by standing + score (largest for "winning now, doomed later", smallest for "losing now, better days").
 * "By region" highlights nobody: the map's colour is the story.
 */
export function storyTeams(model: Model, teams: Team[], id: StoryId): Team[] {
  const placed = teams
    .map((t) => ({ t, x: model.standing(t), y: model.score(t) }))
    .filter((d): d is { t: Team; x: number; y: number } => d.x !== null && d.y !== null)
  const byName = (a: { t: Team }, b: { t: Team }) => a.t.name.localeCompare(b.t.name)
  switch (id) {
    case 'fools-gold':
      return placed
        .filter((d) => d.x >= 50 && d.y >= 50)
        .sort((a, b) => b.x + b.y - (a.x + a.y) || byName(a, b))
        .slice(0, QUADRANT_TOP)
        .map((d) => d.t)
    case 'better-days':
      return placed
        .filter((d) => d.x < 50 && d.y < 50)
        .sort((a, b) => a.x + a.y - (b.x + b.y) || byName(a, b))
        .slice(0, QUADRANT_TOP)
        .map((d) => d.t)
    case 'most-doomed':
    case 'safest': {
      const pick = id === 'most-doomed' ? Math.max : Math.min
      const out: Team[] = []
      const leagues = new Set(teams.filter((t) => model.score(t) !== null).map((t) => t.league))
      for (const lg of [...leagues].sort()) {
        const scored = teams.filter((t) => t.league === lg && model.score(t) !== null)
        const best = pick(...scored.map((t) => model.score(t)!))
        out.push(...scored.filter((t) => model.score(t) === best).sort((a, b) => a.name.localeCompare(b.name)))
      }
      return out
    }
    case 'by-region':
      return []
  }
}
