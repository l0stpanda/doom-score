// Render checks for every fixture (zero console errors), the data rules, logos, theme, the arena (A1), and the
// region zoom, storylines and first-time hints (A2).
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { geoPath } from 'd3-geo'
import App from '../src/App'
import type { Horizon } from '../src/config'
import { parseDataset } from '../src/data'
import { CHART_OVERLAP, chartLayout, frameCamera, mapLayout, mapProjection, regionCamera } from '../src/layout'
import { makeModel } from '../src/model'
import { QUADRANT_TOP, storyTeams } from '../src/storylines'
import { mapShapes } from '../src/regions'
import { suggestions } from '../src/teamFacts'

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
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null) // jsdom has no canvas; the heat surface is skipped
  window.history.replaceState(null, '', '/')
  Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true, writable: true })
  localStorage.clear()
  delete document.documentElement.dataset.theme
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  // @ts-expect-error tests may install a matchMedia stub
  delete window.matchMedia
})

const home = (file = 'scores_real.csv') => render(<App dataset={dataset(file)} path="/" />)
/** A team's mark on the stage (its accessible name starts "Team, LEAGUE, ..."). */
const mark = (name: string) =>
  within(document.querySelector('.stage .marks') as HTMLElement).getByRole('button', { name: new RegExp(`^${name}, `) })
/** A team's mark whether or not it is on show (hidden marks are aria-hidden). */
const anyMark = (name: string) => document.querySelector<HTMLElement>(`.stage .mark-btn[aria-label^="${name},"]`)!
const shownMarks = () => [...document.querySelectorAll<HTMLElement>('.stage .mark-btn')].filter((m) => m.style.opacity !== '0')
const xy = (el: HTMLElement) => el.style.transform.match(/-?[\d.]+/g)!.map(Number)
const card = () => screen.queryByRole('complementary')
const key = (k: string) => fireEvent.keyDown(window, { key: k })

const FIXTURES: [string, string, Horizon][] = [
  ['1 real file', 'scores_real.csv', '1yr'],
  ['3 no 3-season columns', 'scores_no_3yr.csv', '1yr'],
  ['4 one pillar removed', 'scores_no_finances.csv', '1yr'],
  ['6 flat scores', 'scores_flat.csv', '1yr'],
]

describe.each(FIXTURES)('fixture %s', (_name, file, horizon) => {
  it('renders / (every team on the stage, no table under it) with no console errors', () => {
    render(<App dataset={dataset(file)} horizon={horizon} path="/" />)
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText('All teams')).toBeNull()
    expect(document.querySelectorAll('.stage .mark-btn').length).toBe(151)
    key('m')
    key('c')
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

describe('data rules', () => {
  it('lists NBA and NFL teams as not scored, with their league chips marked', () => {
    home()
    const head = within(screen.getByRole('banner'))
    expect(head.getByRole('button', { name: /NBA\s*· not scored yet/ })).toBeTruthy()
    expect(head.getByRole('button', { name: /NFL\s*· not scored yet/ })).toBeTruthy()
    expect(head.getByRole('button', { name: /^WNBA$/ })).toBeTruthy() // no "current season" on the chips
    expect(head.getByRole('button', { name: /^PWHL$/ })).toBeTruthy()
    expect(head.getByRole('button', { name: /^MLB$/ })).toBeTruthy()
    expect(head.queryByText(/outlook/i)).toBeNull() // no outlook label in the header
    const unscored = [...document.querySelectorAll('.stage .mark-btn')].filter((m) => m.getAttribute('aria-label')!.endsWith('not scored yet'))
    expect(unscored.length).toBeGreaterThanOrEqual(62)
  })

  it('shows a blank pillar as n/a, never 0', () => {
    // WNBA continuity is blank on current rows
    render(<App dataset={dataset('scores_real.csv')} path="/team/WNBA-LAS" />)
    const row = screen.getAllByRole('row').find((r) => within(r).queryByRole('rowheader', { name: 'Continuity' }))
    expect(row && within(row).getByText('n/a')).toBeTruthy()
  })

  it('the drive pillars sum to the score shown', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/team/MLB-colorado-rockies" />)
    expect(screen.getByText('Together these give a score of 96')).toBeTruthy()
  })

  it('a PWHL team page says there is not enough data for the outlook, track record and similar teams', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/team/PWHL-HAM" />)
    for (const h of ['Three-season outlook', 'Have we been right about them?', 'Teams that looked like this']) {
      const sec = screen.getByRole('heading', { name: h }).closest('section')!
      expect(sec.textContent).toContain('There’s not enough data for this yet')
    }
  })

  it('teams that looked like this show their record the next season, beside their doom', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/team/MLB-arizona-diamondbacks" />)
    const sox = screen.getByText('Chicago White Sox').closest('li')!
    expect(sox.textContent).toContain('Similar team in 2010')
    expect(sox.textContent).toContain('2011 outcome:')
    expect(sox.querySelector('.sim-record')!.textContent).toBe('.488 win rate') // the 2011 White Sox: 79-83
    expect(sox.querySelector('.sim-doom strong')!.textContent).toBe('59')
    // older than the history file (it starts in 2008): the record comes from the model data
    const padres = screen.getByText('San Diego Padres').closest('li')!
    expect(padres.querySelector('.sim-record')!.textContent).toBe('.546 win rate')
  })

  it('the team panel says what order its arrows step through', () => {
    window.history.replaceState(null, '', '/?team=MLB-colorado-rockies')
    home()
    const next = within(card()!).getByRole('button', { name: 'Next team' })
    expect(next.getAttribute('aria-describedby')).toBe('dock-step-order')
    expect(within(card()!).getByText('A–Z, by doom band')).toBeTruthy()
  })

  it('search finds a not-scored team by city', () => {
    home()
    fireEvent.change(within(screen.getByRole('banner')).getByRole('combobox'), { target: { value: 'Green Bay' } })
    expect(screen.getByRole('option', { name: /Green Bay Packers/ })).toBeTruthy()
  })
})

describe('logos', () => {
  it('every team in every league has a logo in the manifest', () => {
    const ds = dataset('scores_real.csv')
    const ids = new Set([...ds.scores, ...ds.registry].map((r) => String(r.team_id)))
    expect(ids.size).toBe(151)
    expect([...ids].filter((id) => !ds.logos[id])).toEqual([])
  })

  it('shows logos on the stage and in the card', () => {
    const { container } = home()
    expect(container.querySelector('.stage image[href="/logos/WNBA-LAS.svg"]')).toBeTruthy()
    fireEvent.click(mark('Boston Fleet'))
    expect(card()!.querySelector('.tp-head image[href="/logos/PWHL-BOS.png"]')).toBeTruthy()
  })

  it('falls back to the monogram on the same disc when a logo is missing', () => {
    const logos = JSON.parse(fx('logos.json'))
    delete logos['MLB-colorado-rockies']
    const { container } = render(<App dataset={dataset('scores_real.csv', JSON.stringify(logos))} path="/team/MLB-colorado-rockies" />)
    const m = container.querySelector('.tp-head .team-mark')!
    expect(m.querySelector('image')).toBeNull()
    expect(m.querySelector('text')?.textContent).toBe('COL')
  })

  it('rings expansion teams with a dashed line', () => {
    const { container } = home()
    const dashed = [...container.querySelectorAll('.stage .mark-btn .team-mark > circle')].filter((c) => c.getAttribute('stroke-dasharray'))
    expect(dashed.length).toBe(4)
  })

  it('labels marks for screen readers', () => {
    home()
    expect(mark('Colorado Rockies').getAttribute('aria-label')).toBe('Colorado Rockies, MLB, doom 96, doomed')
    expect(mark('Green Bay Packers').getAttribute('aria-label')).toBe('Green Bay Packers, NFL, not scored yet')
  })
})

describe('theme', () => {
  it('is dark by default; the toggle switches to light and remembers it', () => {
    home()
    expect(document.documentElement.dataset.theme).toBeUndefined()
    fireEvent.click(screen.getByRole('button', { name: 'Light theme' }))
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem('doom-theme')).toBe('light')
    fireEvent.click(screen.getByRole('button', { name: 'Dark theme' }))
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })
})

const stage = () => document.querySelector('.stage') as HTMLElement
const regionSelect = () => screen.getByRole('combobox', { name: 'Region' }) as HTMLSelectElement
const regionPath = (name: string) =>
  [...stage().querySelectorAll<SVGPathElement>('path.region')].find((p) => p.querySelector('title')?.textContent?.startsWith(name))!

describe('A1: stage and switch', () => {
  const toggle = (v: 'Map' | 'Chart') => within(screen.getByRole('group', { name: 'Show teams on' })).getByRole('button', { name: v })

  it('opens in Chart mode; the toggle and M / C switch modes and ?view= follows', () => {
    home()
    expect(stage().dataset.view).toBe('chart')
    expect(toggle('Chart').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(toggle('Map'))
    expect(stage().dataset.view).toBe('map')
    expect(window.location.search).toBe('?view=map')
    key('c')
    expect(stage().dataset.view).toBe('chart')
    key('M')
    expect(stage().dataset.view).toBe('map')
  })

  it('M / C do nothing while typing in search', () => {
    home()
    const box = within(screen.getByRole('banner')).getByRole('combobox', { name: 'Search teams' })
    fireEvent.keyDown(box, { key: 'm' })
    expect(stage().dataset.view).toBe('chart')
  })

  it('the same marks move between modes; switching to the map lets go of the team picked on the chart', () => {
    home()
    const before = xy(anyMark('Colorado Rockies'))
    fireEvent.click(mark('Colorado Rockies'))
    expect(card()?.getAttribute('aria-label')).toBe('Colorado Rockies')
    key('m')
    const el = anyMark('Colorado Rockies')
    expect(xy(el)).not.toEqual(before)
    expect(el.classList.contains('selected')).toBe(false)
    expect(el.style.opacity).toBe('0') // the whole map shows no teams
    expect(card()).toBeNull()
    expect(new URLSearchParams(window.location.search).get('team')).toBeNull()
    expect(new URLSearchParams(window.location.search).get('view')).toBe('map')
    key('c')
    expect(card()).toBeNull() // still let go back on the chart
  })

  it('a shared link opens that mode with the card open', () => {
    window.history.replaceState(null, '', '/?view=map&team=WNBA-LAS')
    home()
    expect(stage().dataset.view).toBe('map')
    expect(card()?.getAttribute('aria-label')).toBe('Los Angeles Sparks')
  })

  it('every mark is clickable in Chart mode; the whole map shows no teams, only the selected one', () => {
    home()
    const marks = [...document.querySelectorAll<HTMLElement>('.stage .mark-btn')]
    expect(marks.every((m) => m.tagName === 'BUTTON' && m.tabIndex === 0 && m.getAttribute('aria-hidden') === null)).toBe(true)
    fireEvent.click(mark('Seattle Torrent'))
    expect(card()?.getAttribute('aria-label')).toBe('Seattle Torrent')
    key('m')
    expect(shownMarks()).toEqual([])
    // a team picked on the map (here from the search) comes through
    const box = within(screen.getByRole('banner')).getByRole('combobox', { name: 'Search teams' })
    fireEvent.change(box, { target: { value: 'Seattle Torrent' } })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(card()?.getAttribute('aria-label')).toBe('Seattle Torrent')
    expect(shownMarks().map((m) => m.getAttribute('aria-label')!.split(',')[0])).toEqual(['Seattle Torrent'])
    key('Escape')
    expect(card()).toBeNull()
    expect(shownMarks()).toEqual([])
    const hidden = [...document.querySelectorAll<HTMLElement>('.stage .mark-btn')]
    expect(hidden.every((m) => m.tabIndex === -1 && m.getAttribute('aria-hidden') === 'true')).toBe(true)
    expect(within(stage()).getByText('Click a region to zoom in')).toBeTruthy()
  })

  it('Tab order runs by league, then score', () => {
    home()
    const names = [...document.querySelectorAll<HTMLElement>('.stage .mark-btn')].map((m) => m.getAttribute('aria-label')!)
    const leagues = names.map((n) => n.split(', ')[1])
    expect(leagues).toEqual([...leagues].sort())
    const mlb = names.filter((n) => n.includes(', MLB, ')).map((n) => Number(n.match(/doom (\d+)/)![1]))
    expect(mlb).toEqual([...mlb].sort((a, b) => b - a))
  })

  it('unscored teams sit in a labelled row on the chart; teams without a location in one on the map', () => {
    home()
    expect(within(stage()).getByText('Not scored yet')).toBeTruthy()
    const below = [mark('Boston Celtics'), mark('Green Bay Packers')].map((m) => xy(m)[1] > xy(mark('Colorado Rockies'))[1])
    expect(below).toEqual([true, true])
    key('m')
    expect(within(stage()).queryByText('Location not added yet')).toBeNull() // no teams on the whole map
    const rowYs = ['Los Angeles Sparks', 'Boston Fleet', 'Vegas Vanguards'].map((n) => xy(anyMark(n))[1])
    expect(Math.max(...rowYs) - Math.min(...rowYs)).toBeLessThan(30) // one band along the bottom
    expect(rowYs[0]).toBeGreaterThan(xy(anyMark('Miami Marlins'))[1])
  })

  it('a selected team without a location comes through on the map, in its labelled row', () => {
    window.history.replaceState(null, '', '/?view=map&team=WNBA-LAS')
    home()
    expect(within(stage()).getByText('Location not added yet')).toBeTruthy()
    expect(shownMarks().map((m) => m.getAttribute('aria-label')!.split(',')[0])).toEqual(['Los Angeles Sparks'])
  })

  it('teams sharing a city fan out on the map: no two marks overlap', () => {
    home()
    key('m')
    const pts = [...document.querySelectorAll<HTMLElement>('.stage .mark-btn:not(.big):not(.selected)')].map(xy)
    let min = Infinity
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) min = Math.min(min, Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]))
    expect(min).toBeGreaterThanOrEqual(20)
  })

  it('touching expansion teams fan out on the chart (each clickable, counted on hover)', () => {
    // on a short stage Hamilton (65) and San Jose (61) share an estimated record and touch
    const model = makeModel(dataset('scores_real.csv'), '1yr')
    const lay = chartLayout(model, model.teams, 900, 420, 20)
    const [a, b] = ['PWHL-HAM', 'PWHL-SJ'].map((id) => lay.pos.get(id)!)
    expect(a.cluster).toBe(2)
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(20)
    expect(lay.pos.get('PWHL-DET')!.cluster).toBe(1)
    // on the full stage they are already apart, and every expansion mark is its own button
    home()
    const ps = ['Hamilton Havoc', 'San Jose Sea Lions', 'Vegas Vanguards', 'Detroit Clutch'].map((n) => xy(mark(n)))
    for (let i = 0; i < ps.length; i++)
      for (let j = i + 1; j < ps.length; j++) expect(Math.hypot(ps[i][0] - ps[j][0], ps[i][1] - ps[j][1])).toBeGreaterThanOrEqual(20)
  })

  it('hover shows the name, then doom and win % on their own lines', () => {
    home()
    fireEvent.mouseEnter(mark('Colorado Rockies'))
    const tip = within(stage()).getByRole('status')
    expect(tip.querySelector('.tip-name')!.textContent).toBe('Colorado Rockies')
    expect([...tip.querySelectorAll('dt, dd')].map((e) => e.textContent)).toEqual(['Doom', '96', 'Win %', '35.8%'])
    fireEvent.mouseEnter(mark('Green Bay Packers'))
    expect([...within(stage()).getByRole('status').querySelectorAll('dd')].map((e) => e.textContent)[0]).toBe('–')
  })

  it('marks are 52px with one league shown, 40px with all', () => {
    home()
    const w = () => mark('Kansas City Royals').querySelector('svg')!.style.width
    expect(w()).toBe('40px')
    fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: /^MLB$/ }))
    expect(w()).toBe('52px')
    expect(document.querySelector<HTMLElement>('.stage .mark-btn[aria-label^="Boston Fleet,"]')!.style.opacity).toBe('0')
  })

  it('typing in the search highlights the matching teams letter by letter; clearing it restores them', () => {
    home()
    const box = within(screen.getByRole('banner')).getByRole('combobox', { name: 'Search teams' })
    const lit = () => shownMarks().filter((m) => m.style.opacity === '1').map((m) => m.getAttribute('aria-label')!.split(',')[0])
    const all = lit().length
    fireEvent.change(box, { target: { value: 'r' } })
    const r = lit()
    expect(r.length).toBeLessThan(all)
    expect(r).toContain('Colorado Rockies')
    fireEvent.change(box, { target: { value: 'ro' } })
    const ro = lit()
    expect(ro.length).toBeLessThan(r.length)
    expect(ro.every((n) => r.includes(n))).toBe(true)
    fireEvent.change(box, { target: { value: 'rockies' } })
    expect(lit()).toEqual(['Colorado Rockies'])
    expect(mark('New York Yankees').style.opacity).toBe('0.15')
    // on the map the matches come through
    key('m')
    expect(shownMarks().map((m) => m.getAttribute('aria-label')!.split(',')[0])).toEqual(['Colorado Rockies'])
    key('c')
    fireEvent.change(box, { target: { value: '' } })
    expect(lit().length).toBe(all)
  })

  it('crowded chart marks are nudged apart, each moved one with a line to a dot at its true spot', () => {
    const model = makeModel(dataset('scores_real.csv'), '1yr')
    const size = 40
    const lay = chartLayout(model, model.teams, 1280, 640, size)
    const placed = model.teams.filter((t) => model.score(t) !== null && model.standing(t) !== null).map((t) => lay.pos.get(t.id)!)
    let min = Infinity
    for (let i = 0; i < placed.length; i++)
      for (let j = i + 1; j < placed.length; j++) min = Math.min(min, Math.hypot(placed[i].x - placed[j].x, placed[i].y - placed[j].y))
    expect(min).toBeGreaterThanOrEqual(size * (1 - CHART_OVERLAP) - 0.5)
    expect(placed.some((p) => p.anchor)).toBe(true)
    home()
    const lines = stage().querySelectorAll('.leaders.on-chart line')
    expect(lines.length).toBeGreaterThan(0)
    expect(stage().querySelectorAll('.leaders.on-chart circle').length).toBe(lines.length)
  })

  it('search finds a team and opens it; nothing is kept as a saved team', () => {
    home()
    expect(within(stage()).queryByText(/Featured/)).toBeNull()
    fireEvent.change(within(screen.getByRole('banner')).getByRole('combobox'), { target: { value: 'Rockies' } })
    fireEvent.mouseDown(screen.getByRole('option', { name: /Colorado Rockies/ }))
    expect(mark('Colorado Rockies').classList.contains('selected')).toBe(true)
    expect(card()?.getAttribute('aria-label')).toBe('Colorado Rockies')
    expect(screen.queryByRole('button', { name: 'Make this my team' })).toBeNull()
    expect(Object.keys(localStorage).filter((k) => !k.startsWith('doom-hint-'))).toEqual([])
    cleanup()
    window.history.replaceState(null, '', '/')
    home()
    expect(mark('Colorado Rockies').classList.contains('selected')).toBe(false)
  })

  it('arrow keys step Prev / Next inside the card; Esc closes it', () => {
    home()
    fireEvent.click(mark('Colorado Rockies'))
    key('ArrowRight')
    expect(card()?.getAttribute('aria-label')).not.toBe('Colorado Rockies')
    key('ArrowLeft')
    expect(card()?.getAttribute('aria-label')).toBe('Colorado Rockies')
    key('Escape')
    expect(card()).toBeNull()
    expect(window.location.search).toBe('')
  })

  it('reduced motion switches instantly', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener() {}, removeEventListener() {} })
    home()
    expect(stage().dataset.motion).toBe('off')
  })

  it('lets keyboard users scroll preview details without accidentally switching teams; Escape still closes', () => {
    home()
    fireEvent.click(mark('Colorado Rockies'))
    const details = screen.getByRole('region', {name:'Team preview details'})
    details.focus()
    fireEvent.keyDown(details, {key:'ArrowDown'})
    expect(card()!.getAttribute('aria-label')).toBe('Colorado Rockies')
    fireEvent.keyDown(details, {key:'Escape'})
    expect(card()).toBeNull()
  })

  it('clears the open team preview when expanding the chart and lets users open it again', () => {
    window.matchMedia = vi.fn((query) => ({ matches: query === '(max-width: 950px)', addEventListener() {}, removeEventListener() {} }) as MediaQueryList)
    home()
    fireEvent.click(screen.getByRole('button', { name: 'Exit expanded chart' }))
    fireEvent.click(mark('Colorado Rockies'))
    fireEvent.click(screen.getByRole('button', { name: 'Expand chart' }))
    expect(card()).toBeNull()
    expect(screen.getByRole('button', { name: 'Exit expanded chart' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(mark('Colorado Rockies'))
    expect(card()?.getAttribute('aria-label')).toBe('Colorado Rockies')
    fireEvent.click(screen.getByRole('button', { name: 'Exit expanded chart' }))
    expect(screen.getByRole('button', { name: 'Expand chart' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('expands preview details on request and reopens compact after closing', () => {
    home()
    fireEvent.click(mark('Colorado Rockies'))
    const toggle = screen.getByRole('button', {name:'Details', exact:true})
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(toggle)
    expect(screen.getByRole('button', {name:'Less', exact:true}).getAttribute('aria-expanded')).toBe('true')
    expect(card()!.getAttribute('aria-label')).toBe('Colorado Rockies')
    fireEvent.click(screen.getByRole('button', {name:'Close', exact:true}))
    fireEvent.click(mark('Colorado Rockies'))
    expect(screen.getByRole('button', {name:'Details', exact:true}).getAttribute('aria-expanded')).toBe('false')
  })

  it.each([0, 168])('fits every region, including South Texas, with a desktop dock inset of %i', (dock) => {
    const model = makeModel(dataset('scores_real.csv'), '1yr')
    const regions = mapShapes(model.topo)!.regions
    const width = 1280, height = 660
    const margin = dock ? 35 : 20
    const camera = frameCamera(width, height, 0, dock, regions)
    const path = geoPath(mapProjection(width, height, 0, camera))
    expect(regions.some((region) => region.properties.name === 'South Texas')).toBe(true)
    for (const region of regions) {
      const [[left, top], [right, bottom]] = path.bounds(region)
      expect(left).toBeGreaterThan(margin)
      expect(top).toBeGreaterThan(margin)
      expect(right).toBeLessThan(width - margin)
      expect(bottom).toBeLessThan(height - dock - margin)
    }
  })

  it('keeps the selected team location visible above a tall mobile map preview', () => {
    const width = 390, height = 689, preview = 440
    const camera = frameCamera(width, height, 0, preview)
    const point = mapProjection(width, height, 0, camera)([-104.99, 39.74])!
    expect(point[0]).toBeGreaterThan(0)
    expect(point[0]).toBeLessThan(width)
    expect(point[1]).toBeGreaterThan(0)
    expect(point[1]).toBeLessThan(height - preview)
  })

  it.each(['Mountain West', 'New York'])('fits the %s outline and NBA markers above the mobile preview', (name) => {
    const data = dataset('scores_real.csv')
    const shape = mapShapes(data.topo)!.regions.find((region) => region.properties.name === name)!
    const teams = makeModel(data, '1yr').teams.filter((team) => team.league === 'NBA' && team.lat !== null && team.lon !== null)
    const regionTeams = teams.filter((team) => team.regionId === shape.properties.region_id)
    expect(regionTeams.length).toBeGreaterThan(0)
    const ids = new Set(regionTeams.map((team) => team.id))
    const camera = regionCamera(390, 583, 0, regionTeams, shape, 220)
    const layout = mapLayout(teams, 390, 583, 44, camera, 52, true, 220, ids)
    const [[left, top], [right, bottom]] = geoPath(layout.proj).bounds(shape)
    expect(left).toBeGreaterThanOrEqual(39)
    expect(top).toBeGreaterThanOrEqual(39)
    expect(right).toBeLessThanOrEqual(351)
    expect(bottom).toBeLessThanOrEqual(324)
    for (const id of ids) {
      const { x, y } = layout.pos.get(id)!
      expect(x).toBeGreaterThanOrEqual(34)
      expect(x).toBeLessThanOrEqual(356)
      expect(y).toBeGreaterThanOrEqual(34)
      expect(y).toBeLessThanOrEqual(329)
    }
  })

  it('zooms the mobile map from the region picker and resets through All regions', () => {
    home()
    key('m')
    const picker = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Choose a region' })
    const mountainWest = within(picker).getByRole<HTMLOptionElement>('option', { name: 'Mountain West' })
    fireEvent.change(picker, { target: { value: mountainWest.value } })
    expect(within(stage()).getByRole('navigation').textContent).toContain('Mountain West')
    fireEvent.change(picker, { target: { value: '' } })
    expect(within(stage()).getByText('Click a region to zoom in')).toBeTruthy()
  })

  it('clicking a region zooms in to its teams; Esc and the breadcrumb zoom out', () => {
    home()
    key('m')
    expect(stage().querySelectorAll('path.region').length).toBe(23)
    const ny = regionPath('New York')
    const before = xy(anyMark('New York Yankees'))
    act(() => { fireEvent.click(ny) })
    expect(within(stage()).getByRole('navigation').textContent).toContain('New York')
    const shown = shownMarks()
    expect(shown.map((m) => m.getAttribute('aria-label')!.split(',')[0])).toContain('New York Yankees')
    expect(anyMark('Colorado Rockies').style.opacity).toBe('0')
    expect(xy(anyMark('New York Yankees'))).not.toEqual(before)
    key('Escape')
    expect(shownMarks()).toEqual([])
    expect(within(stage()).getByText('Click a region to zoom in')).toBeTruthy()
    act(() => { fireEvent.click(regionPath('New York')) })
    fireEvent.click(screen.getByRole('button', { name: 'Zoom out to all regions' }))
    expect(shownMarks()).toEqual([])
  })

  it('zoomed in, logos are twice the size and crowds spread evenly, each with a line to a dot at its real spot', () => {
    home()
    key('m')
    act(() => { fireEvent.click(regionPath('New York')) })
    const shown = shownMarks()
    expect(shown.every((m) => m.querySelector('svg')!.style.width === '80px')).toBe(true) // 2 x 40
    const pts = shown.map(xy)
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) expect(Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1])).toBeGreaterThanOrEqual(80)
    // the New York teams share a few spots: every one moved off its spot has a leader line and a dot there
    const lines = stage().querySelectorAll('.leaders line')
    expect(lines.length).toBeGreaterThanOrEqual(shown.length - 1)
    expect(stage().querySelectorAll('.leaders circle').length).toBe(lines.length)
    // evenly spread: neighbours round the ring are the same distance from its centre
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length
    const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length
    const r = pts.map((p) => Math.hypot(p[0] - cx, p[1] - cy))
    expect(Math.max(...r) - Math.min(...r)).toBeLessThan(2)
    key('Escape')
    expect(stage().querySelector('.leaders')).toBeNull()
  })

  it('regions zoom from the keyboard too', () => {
    home()
    key('m')
    const ny = regionPath('New York')
    expect(ny.getAttribute('tabindex')).toBe('0')
    act(() => { fireEvent.keyDown(ny, { key: 'Enter' }) })
    expect(within(stage()).getByRole('navigation').textContent).toContain('New York')
  })

  it('the zoomed region stays highlighted back in Chart mode; the region dropdown shows it and clears it', () => {
    home()
    key('m')
    act(() => { fireEvent.click(regionPath('New York')) })
    key('c')
    expect(mark('Colorado Rockies').style.opacity).toBe('0.15')
    expect(mark('New York Yankees').style.opacity).toBe('1')
    const caption = () => stage().querySelector('.stage-caption')?.textContent
    expect(caption()).toMatch(/^New York: \d+ teams, average doom \d+$/)
    expect(regionSelect().selectedOptions[0].textContent).toBe('New York')
    fireEvent.change(regionSelect(), { target: { value: '' } })
    expect(mark('Colorado Rockies').style.opacity).toBe('1')
    expect(caption()).toBeUndefined()
  })

  it('the region dropdown filters the chart to one of the map regions, and the map zooms to it', () => {
    home()
    const names = [...regionSelect().options].map((o) => o.textContent)
    expect(names[0]).toBe('All regions')
    expect(names.slice(1)).toEqual([...names.slice(1)].sort((a, b) => a!.localeCompare(b!)))
    expect(names).toContain('New York')
    const ny = [...regionSelect().options].find((o) => o.textContent === 'New York')!.value
    fireEvent.change(regionSelect(), { target: { value: ny } })
    expect(mark('Colorado Rockies').style.opacity).toBe('0.15')
    expect(mark('New York Yankees').style.opacity).toBe('1')
    key('m')
    expect(within(stage()).getByRole('navigation').textContent).toContain('New York')
    expect(screen.queryByRole('combobox', { name: 'Region' })).toBeNull() // Chart mode only
  })

  it('the map legend explains the colours', () => {
    home()
    expect(within(stage()).getByText('Bright future')).toBeTruthy()
    expect(within(stage()).getByText('No teams nearby')).toBeTruthy()
  })
})

describe.each(FIXTURES)('A2: storylines compute on fixture %s', (_name, file, horizon) => {
  const model = makeModel(dataset(file), horizon)
  const teams = model.teams
  const placed = teams.filter((t) => model.score(t) !== null && model.standing(t) !== null)
  const sum = (t: (typeof teams)[number]) => model.standing(t)! + model.score(t)!

  it('"Winning now, doomed later": up to 8 teams in that corner, the deepest in', () => {
    const got = storyTeams(model, teams, 'fools-gold')
    const corner = placed.filter((t) => model.standing(t)! >= 50 && model.score(t)! >= 50)
    expect(got.length).toBe(Math.min(QUADRANT_TOP, corner.length))
    expect(got.every((t) => corner.includes(t))).toBe(true)
    const floor = Math.min(...got.map(sum))
    expect(corner.filter((t) => !got.includes(t)).every((t) => sum(t) <= floor)).toBe(true)
  })

  it('"Losing now, better days ahead": up to 8 teams in that corner, the deepest in', () => {
    const got = storyTeams(model, teams, 'better-days')
    const corner = placed.filter((t) => model.standing(t)! < 50 && model.score(t)! < 50 && model.quadrant(t) !== null)
    expect(got.length).toBe(Math.min(QUADRANT_TOP, corner.length))
    const ceiling = got.length ? Math.max(...got.map(sum)) : -Infinity
    expect(corner.filter((t) => !got.includes(t)).every((t) => sum(t) >= ceiling)).toBe(true)
  })

  it('most doomed and safest: the extreme score in every scored league', () => {
    const leagues = new Set(teams.filter((t) => model.score(t) !== null).map((t) => t.league))
    for (const [id, pick] of [['most-doomed', Math.max], ['safest', Math.min]] as const) {
      const got = storyTeams(model, teams, id)
      expect(new Set(got.map((t) => t.league))).toEqual(leagues)
      for (const t of got) {
        const scores = teams.filter((u) => u.league === t.league && model.score(u) !== null).map((u) => model.score(u)!)
        expect(model.score(t)).toBe(pick(...scores))
      }
    }
  })
})

describe('A2: storylines row', () => {
  const chip = (name: string) => within(screen.getByRole('group', { name: 'Storylines' })).getByRole('button', { name })

  it('a chip picks its mode, dims the rest, captions the stage and goes in the URL', () => {
    home()
    fireEvent.click(chip('Winning now, doomed later'))
    expect(stage().dataset.view).toBe('chart')
    expect(new URLSearchParams(window.location.search).get('story')).toBe('fools-gold')
    expect(chip('Winning now, doomed later').getAttribute('aria-pressed')).toBe('true')
    expect(within(stage()).getByText('Strong records now, but their outlook says the slide is coming.')).toBeTruthy()
    const lit = shownMarks().filter((m) => m.style.opacity === '1')
    const model = makeModel(dataset('scores_real.csv'), '1yr')
    expect(lit.length).toBe(Math.min(QUADRANT_TOP, model.teams.filter((t) => model.quadrant(t) === 'cliff').length))
    expect(mark('Colorado Rockies').style.opacity).toBe('0.15') // losing now
  })

  it('clicking the active chip again restores the view you had, region filter included', () => {
    home()
    key('m')
    act(() => { fireEvent.click(regionPath('New York')) })
    key('c') // the region carries over to the chart, where the storylines are
    expect(regionSelect().selectedOptions[0].textContent).toBe('New York')
    fireEvent.click(chip('Most doomed in each league'))
    expect(regionSelect().value).toBe('')
    fireEvent.click(chip('Safest in each league')) // switching storylines keeps the view to go back to
    fireEvent.click(chip('Safest in each league'))
    expect(stage().dataset.view).toBe('chart')
    expect(regionSelect().selectedOptions[0].textContent).toBe('New York')
    expect(window.location.search).not.toContain('story')
  })

  it('"Clear" restores everything too', () => {
    home()
    fireEvent.click(chip('Most doomed in each league'))
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(shownMarks().every((m) => m.style.opacity === '1')).toBe(true)
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull()
  })

  it('the storylines are Chart mode only: hidden on the map, and going to the map ends one', () => {
    home()
    expect(screen.queryByRole('button', { name: 'Doom by region' })).toBeNull()
    fireEvent.click(chip('Most doomed in each league'))
    key('m')
    expect(screen.queryByRole('group', { name: 'Storylines' })).toBeNull()
    expect(shownMarks()).toEqual([])
    expect(window.location.search).not.toContain('story')
    key('c')
    expect(chip('Most doomed in each league').getAttribute('aria-pressed')).toBe('false')
  })

  it('a shared ?story= link opens that storyline', () => {
    window.history.replaceState(null, '', '/?story=most-doomed')
    home()
    expect(chip('Most doomed in each league').getAttribute('aria-pressed')).toBe('true')
    expect(within(stage()).getByText('The single most doomed team in every scored league.')).toBeTruthy()
  })
})

describe('A2: first-time hints', () => {
  const hints = () => [...document.querySelectorAll<HTMLElement>('.hint')]
  const nextTask = () => act(() => new Promise((r) => setTimeout(r, 0)))

  it('the hover hint shows once, and goes on the next click', async () => {
    home()
    fireEvent.mouseEnter(mark('Colorado Rockies'))
    expect(hints().map((h) => h.textContent)).toEqual(['Higher up = more doomed than its league'])
    await nextTask()
    act(() => { fireEvent.pointerDown(document.body) })
    expect(hints()).toEqual([])
    fireEvent.mouseEnter(mark('Kansas City Royals'))
    expect(hints()).toEqual([])
    cleanup()
    home()
    fireEvent.mouseEnter(mark('Colorado Rockies'))
    expect(hints()).toEqual([]) // remembered
  })

  it('the first switch to Map explains the colour, once', async () => {
    home()
    key('m')
    expect(hints().map((h) => h.dataset.hint)).toEqual(['map'])
    await nextTask()
    key('c')
    key('m')
    expect(hints()).toEqual([])
  })

  it('first card and first storyline get their hints', async () => {
    home()
    fireEvent.click(mark('Colorado Rockies'))
    await act(() => new Promise((r) => setTimeout(r, 600))) // the panel's hint waits for it to slide up
    expect(hints().map((h) => h.textContent)).toEqual(['Click another team to swap it in, or Full page for the whole story'])
    await nextTask()
    act(() => { fireEvent.pointerDown(document.body) })
    key('Escape')
    fireEvent.click(within(screen.getByRole('group', { name: 'Storylines' })).getByRole('button', { name: 'Safest in each league' }))
    expect(hints().map((h) => h.textContent)).toEqual(['Tap the chip again to clear'])
  })

  it('never shows two at once; a hint that could not show waits for later', () => {
    home()
    fireEvent.mouseEnter(mark('Colorado Rockies'))
    fireEvent.click(mark('Colorado Rockies')) // a click with no pointer-down: the hover hint is still up
    expect(hints().map((h) => h.dataset.hint)).toEqual(['hover'])
    expect(localStorage.getItem('doom-hint-card')).toBeNull()
  })

  it('goes by itself after 6 seconds', () => {
    vi.useFakeTimers()
    try {
      home()
      fireEvent.mouseEnter(mark('Colorado Rockies'))
      expect(hints().length).toBe(1)
      act(() => { vi.advanceTimersByTime(6000) })
      expect(hints()).toEqual([])
    } finally {
      vi.useRealTimers()
    }
  })

  it('Help resets them', () => {
    localStorage.setItem('doom-hint-hover', '1')
    localStorage.setItem('doom-hint-map', '1')
    render(<App dataset={dataset('scores_real.csv')} path="/help" />)
    fireEvent.click(screen.getByRole('button', { name: 'Show first-time tips again' }))
    expect(localStorage.getItem('doom-hint-hover')).toBeNull()
    expect(localStorage.getItem('doom-hint-map')).toBeNull()
    expect(screen.getByText('Tips will show again.')).toBeTruthy()
  })
})

describe('team panel (click) and team page (compare)', () => {
  const dock = () => document.querySelector<HTMLElement>('.stage .dock:not(.closing)')

  it('a click opens the panel along the bottom; the chart squeezes up once, not on every click', () => {
    home()
    const before = xy(mark('Colorado Rockies'))[1]
    fireEvent.click(mark('Colorado Rockies'))
    expect(dock()?.getAttribute('aria-label')).toBe('Colorado Rockies')
    expect(xy(mark('Colorado Rockies'))[1]).toBeLessThan(before)
    const other = xy(mark('Boston Red Sox'))
    const panel = dock()
    fireEvent.click(mark('Kansas City Royals'))
    expect(dock()).toBe(panel) // the same panel, new contents
    expect(dock()?.getAttribute('aria-label')).toBe('Kansas City Royals')
    expect(xy(mark('Boston Red Sox'))).toEqual(other)
    key('Escape')
    expect(dock()).toBeNull()
    expect(xy(mark('Boston Red Sox'))[1]).toBeGreaterThan(other[1])
  })

  it('clicking the selected team again closes its panel', () => {
    home()
    fireEvent.click(mark('Colorado Rockies'))
    expect(dock()?.getAttribute('aria-label')).toBe('Colorado Rockies')
    fireEvent.click(mark('Colorado Rockies'))
    expect(dock()).toBeNull()
    fireEvent.click(mark('Colorado Rockies'))
    expect(dock()?.getAttribute('aria-label')).toBe('Colorado Rockies')
  })

  it('the panel says why in words and links to the full page and to compare', () => {
    home()
    fireEvent.click(mark('Colorado Rockies'))
    const d = within(dock()!)
    expect(d.getByText(/is pushing their doom up the most\.$/)).toBeTruthy()
    expect(d.getAllByRole('listitem').length).toBeGreaterThan(0)
    expect(d.getByRole('link', { name: /Full page/ }).getAttribute('href')).toBe('/team/MLB-colorado-rockies')
    expect(d.getByRole('link', { name: 'Compare' }).getAttribute('href')).toBe('/team/MLB-colorado-rockies?compare=1')
  })

  it('on the map, the picked team stays above the panel', () => {
    home()
    key('m')
    fireEvent.click(anyMark('Edmonton Oilers'))
    const stageH = stage().getBoundingClientRect().height || 680
    expect(xy(anyMark('Edmonton Oilers'))[1]).toBeLessThan(stageH - 168)
  })

  it('the Why chart labels both directions', () => {
    render(<App dataset={dataset('scores_real.csv')} path="/team/MLB-colorado-rockies" />)
    expect(screen.getByRole('heading', { name: 'Why 96?' })).toBeTruthy()
    expect(screen.getByText('← Pulls doom down')).toBeTruthy()
    expect(screen.getByText('Pushes doom up →')).toBeTruthy()
  })

  it('compare adds a column, a name goes back to one team, × removes a column', () => {
    window.history.replaceState(null, '', '/team/MLB-kansas-city-royals')
    render(<App dataset={dataset('scores_real.csv')} path="/team/MLB-kansas-city-royals" />)
    expect(screen.getAllByRole('article').length).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: '＋ Compare with another team' }))
    const picker = within(screen.getByRole('group', { name: 'Add a team' }))
    fireEvent.click(picker.getAllByRole('button').find((b) => b.textContent!.includes('Closest in their league'))!)
    expect(screen.getAllByRole('article').length).toBe(2)
    expect(window.location.search).toMatch(/^\?vs=MLB-/)
    fireEvent.click(screen.getByRole('button', { name: '＋ Compare with another team' }))
    fireEvent.click(within(screen.getByRole('group', { name: 'Add a team' })).getAllByRole('button')[0])
    expect(screen.getAllByRole('article').length).toBe(3)
    expect(screen.queryByRole('button', { name: '＋ Compare with another team' })).toBeNull() // three at most
    fireEvent.click(screen.getByRole('button', { name: 'Remove Kansas City Royals from the comparison' }))
    expect(screen.getAllByRole('article').length).toBe(2)
    const name = screen.getAllByRole('article')[0].getAttribute('aria-label')!
    fireEvent.click(screen.getByRole('button', { name: `Show only ${name}` }))
    expect(screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'))).toEqual([name])
    expect(window.location.search).toBe('')
    expect(errors).toEqual([])
  })

  it('a ?vs= link opens the comparison (unknown teams dropped) and ?compare=1 opens the picker', () => {
    window.history.replaceState(null, '', '/team/MLB-kansas-city-royals?vs=NHL-boston-bruins,NOPE,MLB-boston-red-sox')
    render(<App dataset={dataset('scores_real.csv')} path="/team/MLB-kansas-city-royals" />)
    expect(screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'))).toEqual(['Kansas City Royals', 'Boston Bruins', 'Boston Red Sox'])
    cleanup()
    window.history.replaceState(null, '', '/team/MLB-kansas-city-royals?compare=1')
    render(<App dataset={dataset('scores_real.csv')} path="/team/MLB-kansas-city-royals" />)
    expect(screen.getByRole('group', { name: 'Add a team' })).toBeTruthy()
  })

  it('suggests only the nearest score and the other end of the same league, without nearby rivals', () => {
    const model = makeModel(dataset('scores_real.csv'), '1yr')
    const kc = model.byId.get('MLB-kansas-city-royals')!
    const sug = suggestions(model, kc, [kc.id])
    expect(sug.map((x) => x.kind)).toEqual(['closest', 'otherEnd'])
    expect(sug.every((x) => x.team.league === kc.league && x.team.id !== kc.id)).toBe(true)
    expect(model.score(sug[1].team)).toBe(Math.min(...model.teams.filter((t) => t.league === 'MLB' && model.score(t) !== null).map((t) => model.score(t)!)))
    expect(new Set(sug.map((x) => x.team.id)).size).toBe(2)
    render(<App dataset={dataset('scores_real.csv')} path="/team/MLB-kansas-city-royals" />)
    fireEvent.click(screen.getByRole('button', { name: '＋ Compare with another team' }))
    const picker = within(screen.getByRole('group', { name: 'Add a team' }))
    expect(picker.getByRole('button', { name: /Closest in their league/ })).toBeTruthy()
    expect(picker.getByRole('button', { name: /Other end of their league/ })).toBeTruthy()
    expect(picker.queryByRole('button', { name: /Nearby rival/i })).toBeNull()
  })
})
