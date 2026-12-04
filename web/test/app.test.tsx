// Build prompt section 7: render / and a team page for each fixture with zero console errors.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import type { Horizon } from '../src/config'
import { parseDataset } from '../src/data'

const fx = (f: string) => readFileSync(resolve(__dirname, 'fixtures', f), 'utf8')
const dataset = (scores: string, logos = fx('logos.json')) =>
  parseDataset({
    scores: fx(scores),
    history: fx('doom_scores_mlb_nhl.csv'),
    comparables: fx('comparables_current.csv'),
    teams: fx('teams_current.csv'),
    logos,
    topo: fx('regions.topo.json'),
  })

let errors: unknown[] = []
beforeEach(() => {
  errors = []
  vi.spyOn(console, 'error').mockImplementation((...a) => { errors.push(a) })
  vi.spyOn(console, 'warn').mockImplementation((...a) => { errors.push(a) })
  window.history.replaceState(null, '', '/')
  Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true, writable: true })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null) // jsdom has no canvas; the heat surface is skipped
  localStorage.clear()
  delete document.documentElement.dataset.theme
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const FIXTURES: [string, string, Horizon][] = [
  ['1 real file', 'scores_real.csv', '1yr'],
  ['3 no 3-season columns', 'scores_no_3yr.csv', '1yr'],
  ['4 one pillar removed', 'scores_no_finances.csv', '1yr'],
  ['6 flat scores', 'scores_flat.csv', '1yr'],
]

describe.each(FIXTURES)('fixture %s', (_name, file, horizon) => {
  it('renders / with no console errors', () => {
    render(<App dataset={dataset(file)} horizon={horizon} path="/" />)
    expect(screen.getByRole('table')).toBeTruthy()
    expect(errors).toEqual([])
  })
  for (const id of ['MLB-colorado-rockies', 'WNBA-LAS', 'PWHL-VGS', 'NBA-boston-celtics']) {
    it(`renders /team/${id} with no console errors`, () => {
      render(<App dataset={dataset(file)} horizon={horizon} path={`/team/${id}`} />)
      expect(screen.getAllByRole('article').length).toBe(1)
      expect(errors).toEqual([])
    })
  }
})

describe('M1 acceptance', () => {
  it('lists NBA and NFL teams as not scored, with their league chips marked', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    const ex = within(document.getElementById('explore')!)
    expect(ex.getByRole('button', { name: /NBA\s*· not scored yet/ })).toBeTruthy()
    expect(ex.getByRole('button', { name: /NFL\s*· not scored yet/ })).toBeTruthy()
    expect(ex.getByRole('button', { name: /WNBA\s*· current season/ })).toBeTruthy()
    expect(ex.getByRole('button', { name: /^MLB$/ })).toBeTruthy()
    expect(screen.getAllByText('Not scored yet').length).toBeGreaterThanOrEqual(62)
  })

  it('shows a blank pillar as n/a, never 0', () => {
    // WNBA continuity is blank on current rows
    render(<App dataset={dataset('scores_real.csv')} path="/team/WNBA-LAS" />)
    const row = screen.getAllByRole('row').find((r) => within(r).queryByRole('rowheader', { name: 'Continuity' }))
    expect(row && within(row).getByText('n/a')).toBeTruthy()
  })

  it('rings expansion teams with a dashed line', () => {
    const { container } = render(<App dataset={dataset('scores_real.csv')} path="/" />)
    const dashed = [...container.querySelectorAll('#explore .scatter .dot .team-mark circle')].filter((c) => c.getAttribute('stroke-dasharray'))
    expect(dashed.length).toBe(4)
  })

  it('selecting a team opens the drawer and sets ?team=', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    fireEvent.click(screen.getByRole('button', { name: /Colorado Rockies/ }))
    expect(screen.getByRole('complementary', { name: 'Colorado Rockies' })).toBeTruthy()
    expect(window.location.search).toBe('?team=MLB-colorado-rockies')
  })

  it('search finds a not-scored team by city', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    fireEvent.change(within(screen.getByRole('banner')).getByRole('combobox'), { target: { value: 'Green Bay' } })
    expect(screen.getByRole('option', { name: /Green Bay Packers/ })).toBeTruthy()
  })

  it('the drive pillars sum to the score shown', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/team/MLB-colorado-rockies" />)
    expect(screen.getByText('Together these give a score of 96')).toBeTruthy()
  })
})

const storyStage = () => within(document.querySelector('.story .stage') as HTMLElement)
const pickInStory = (q: string, option: RegExp) => {
  fireEvent.change(storyStage().getByRole('combobox'), { target: { value: q } })
  fireEvent.mouseDown(storyStage().getByRole('option', { name: option }))
}
const rail = () => within(screen.getByRole('navigation', { name: 'Sections' }))

describe('M2 story', () => {
  it('renders every section and a rail dot for each, with no console errors', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    for (const id of ['pick', 'score', 'quadrants', 'why', 'map', 'explore']) expect(document.getElementById(id)).toBeTruthy()
    expect(rail().getAllByRole('link').length).toBe(6)
    expect(rail().getByRole('link', { name: 'Pick a team' }).getAttribute('aria-current')).toBe('step')
    expect(errors).toEqual([])
  })

  it('a #hash opens the story at that section', () => {
    window.history.replaceState(null, '', '/#why')
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    expect(rail().getByRole('link', { name: 'Why' }).getAttribute('aria-current')).toBe('step')
    expect(storyStage().getByText(/^Together these give a score of \d+$/)).toBeTruthy()
    expect(window.location.hash).toBe('#why')
    expect(errors).toEqual([])
  })

  it('picking a team tells its story', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    pickInStory('Rockies', /Colorado Rockies/)
    expect(screen.getByRole('heading', { name: /^Colorado Rockies: 96, / })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /^Colorado Rockies is / })).toBeTruthy()
  })

  it('a league chip lists that league in the story search', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    fireEvent.click(storyStage().getByRole('button', { name: /^PWHL/ }))
    const opts = storyStage().getAllByRole('option')
    expect(opts.length).toBe(12)
    expect(opts.every((o) => o.textContent!.includes('PWHL'))).toBe(true)
  })

  it('a not-scored team falls back to the featured team, with a note', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    pickInStory('Green Bay', /Green Bay Packers/)
    expect(screen.getByText(/^Green Bay Packers isn’t scored yet, so here’s /)).toBeTruthy()
  })

  it('skip picks the featured team', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    fireEvent.click(screen.getByRole('button', { name: /Skip/ }))
    expect(screen.getAllByRole('heading', { level: 2 }).some((h) => / is Fool’s gold$/.test(h.textContent!))).toBe(true)
  })

  it('a rail dot moves the section and the hash', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    fireEvent.click(rail().getByRole('link', { name: 'Four kinds of team' }))
    expect(window.location.hash).toBe('#quadrants')
  })
})

const scatterDot = (name: RegExp) =>
  [...document.querySelectorAll('#explore .scatter .dot')].find((g) => name.test(g.querySelector('title')?.textContent ?? '')) as SVGGElement
const storyHeadings = () => screen.getAllByRole('heading').map((h) => h.textContent)

describe('logos', () => {
  it('every team in every league has a logo in the manifest', () => {
    const ds = dataset('scores_real.csv')
    const ids = new Set([...ds.scores, ...ds.registry].map((r) => String(r.team_id)))
    expect(ids.size).toBe(151)
    expect([...ids].filter((id) => !ds.logos[id])).toEqual([])
  })

  it('shows logos in the table and the drawer header', () => {
    const { container } = render(<App dataset={dataset('scores_real.csv')} path="/" />)
    expect(container.querySelector('.team-table image[href="/logos/WNBA-LAS.svg"]')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Boston Fleet/ }))
    expect(within(screen.getByRole('complementary')).getByRole('article').querySelector('image[href="/logos/PWHL-BOS.png"]')).toBeTruthy()
  })

  it('falls back to the monogram on the same disc when a logo is missing', () => {
    const logos = JSON.parse(fx('logos.json'))
    delete logos['MLB-colorado-rockies']
    const { container } = render(<App dataset={dataset('scores_real.csv', JSON.stringify(logos))} path="/team/MLB-colorado-rockies" />)
    const mark = container.querySelector('.tp-head .team-mark')!
    expect(mark.querySelector('image')).toBeNull()
    expect(mark.querySelector('text')?.textContent).toBe('COL')
  })

  it('spreads expansion teams whose marks touch, keeps each clickable and counts them on hover', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    // Hamilton (65) and San Jose (61) share an estimated record and nearly a score
    const at = (n: RegExp) => scatterDot(n).style.transform.match(/-?[\d.]+/g)!.map(Number)
    const [a, b] = [at(/Hamilton Havoc/), at(/San Jose Sea Lions/)]
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThanOrEqual(20)
    fireEvent.mouseEnter(scatterDot(/Hamilton Havoc/))
    expect(screen.getByText('2 expansion teams, estimated record')).toBeTruthy()
    fireEvent.click(scatterDot(/San Jose Sea Lions/))
    expect(screen.getByRole('complementary', { name: 'San Jose Sea Lions' })).toBeTruthy()
  })
})

describe('your team vs browsing', () => {
  it('selecting in Explore opens the drawer but keeps the story team; "Make this my team" changes it', () => {
    window.history.replaceState(null, '', '/?team=MLB-colorado-rockies')
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    fireEvent.click(screen.getByRole('button', { name: /Boston Fleet/ }))
    expect(screen.getByRole('complementary', { name: 'Boston Fleet' })).toBeTruthy()
    expect(storyHeadings().some((h) => /^Colorado Rockies: 96/.test(h ?? ''))).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Make this my team' }))
    expect(storyHeadings().some((h) => /^Boston Fleet: \d+/.test(h ?? ''))).toBe(true)
    expect(screen.getByText('Your team')).toBeTruthy()
  })

  it('on a phone a shared ?team= link opens the story at #score, not the drawer', () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true, writable: true })
    window.history.replaceState(null, '', '/?team=MLB-colorado-rockies')
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    expect(screen.queryByRole('complementary')).toBeNull()
    expect(storyHeadings().some((h) => /^Colorado Rockies: 96/.test(h ?? ''))).toBe(true)
    expect(window.location.hash).toBe('#score')
    expect(window.location.search).toBe('?team=MLB-colorado-rockies')
  })
})

describe('theme', () => {
  it('is dark by default; the toggle switches to light and remembers it', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    expect(document.documentElement.dataset.theme).toBeUndefined()
    fireEvent.click(screen.getByRole('button', { name: 'Light theme' }))
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem('doom-theme')).toBe('light')
    fireEvent.click(screen.getByRole('button', { name: 'Dark theme' }))
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })
})

describe('M3 map and linking', () => {
  const exploreMap = () => document.querySelector('#explore .region-map') as HTMLElement
  const region = (id: string) =>
    [...exploreMap().querySelectorAll('path.region')].find((p) => p.querySelector('title')?.textContent?.startsWith(id)) as SVGPathElement

  it('draws every region, a dot per team city, the legend, and lists leagues not on the map', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    expect(exploreMap().querySelectorAll('path.region').length).toBe(23)
    expect(exploreMap().querySelectorAll('.map-cities circle').length).toBe(62)
    expect(region('Mid-South').querySelector('title')!.textContent).toMatch(/Too few teams/)
    expect(within(exploreMap()).getByText('No teams nearby')).toBeTruthy()
    expect(within(exploreMap()).getByText(/PWHL and WNBA aren’t on the map yet/)).toBeTruthy()
    expect(errors).toEqual([])
  })

  it('clicking a region dims the scatter outside it to 15%; clicking again clears', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    fireEvent.click(region('New York'))
    expect(region('Mountain West').getAttribute('fill')).toBe('var(--map-dim)')
    expect(region('New York').getAttribute('fill')).toBe('transparent')
    expect(scatterDot(/Colorado Rockies/).style.opacity).toBe('0.15')
    expect(scatterDot(/New York Yankees/).style.opacity).toBe('1')
    expect(within(exploreMap()).getByText(/Showing New York/)).toBeTruthy()
    fireEvent.click(region('New York'))
    expect(scatterDot(/Colorado Rockies/).style.opacity).toBe('1')
  })

  it('hover is linked: table row -> map region; map region -> table rows and scatter', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    fireEvent.mouseEnter(screen.getByRole('button', { name: /Colorado Rockies/ }).closest('tr')!)
    expect(region('Mountain West').classList.contains('hot')).toBe(true)
    expect(scatterDot(/Colorado Rockies/).style.opacity).toBe('1')
    fireEvent.mouseLeave(screen.getByRole('button', { name: /Colorado Rockies/ }).closest('tr')!)
    fireEvent.mouseEnter(region('New York'))
    expect(screen.getByRole('button', { name: /New York Yankees/ }).closest('tr')!.className).toBe('hovered')
    expect(scatterDot(/Colorado Rockies/).style.opacity).toBe('0.35')
    expect(within(exploreMap()).getByRole('status').textContent).toMatch(/^New York/)
  })

  it('computes the map headline, and a flat fixture flips it', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/" />)
    expect(screen.getByRole('heading', { name: /is the most doomed region$/ })).toBeTruthy()
    cleanup()
    render(<App dataset={dataset('scores_flat.csv')} path="/" />)
    expect(screen.getByRole('heading', { name: 'Doom isn’t very regional' })).toBeTruthy()
  })
})
