// Render checks for every fixture (zero console errors), the data rules, logos, theme, and the arena (A1).
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import type { Horizon } from '../src/config'
import { parseDataset } from '../src/data'
import { chartLayout } from '../src/layout'
import { makeModel } from '../src/model'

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
  it('renders / (every team on the stage, the table) with no console errors', () => {
    render(<App dataset={dataset(file)} horizon={horizon} path="/" />)
    expect(screen.getByRole('table')).toBeTruthy()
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
    expect(head.getByRole('button', { name: /WNBA\s*· current season/ })).toBeTruthy()
    expect(head.getByRole('button', { name: /^MLB$/ })).toBeTruthy()
    expect(screen.getAllByText('Not scored yet').length).toBeGreaterThanOrEqual(62)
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

  it('shows logos on the stage, in the table and in the card', () => {
    const { container } = home()
    expect(container.querySelector('.stage image[href="/logos/WNBA-LAS.svg"]')).toBeTruthy()
    expect(container.querySelector('.team-table image[href="/logos/WNBA-LAS.svg"]')).toBeTruthy()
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

describe('A1: stage and switch', () => {
  const stage = () => document.querySelector('.stage') as HTMLElement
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
    const box = within(screen.getByRole('banner')).getByRole('combobox')
    fireEvent.keyDown(box, { key: 'm' })
    expect(stage().dataset.view).toBe('chart')
  })

  it('the same marks move between modes, and the selection carries through', () => {
    home()
    const before = xy(mark('Colorado Rockies'))
    fireEvent.click(mark('Colorado Rockies'))
    expect(card()?.getAttribute('aria-label')).toBe('Colorado Rockies')
    key('m')
    const el = mark('Colorado Rockies')
    expect(xy(el)).not.toEqual(before)
    expect(el.classList.contains('selected')).toBe(true)
    expect(el.style.zIndex).toBe('4') // travels on top
    expect(card()?.getAttribute('aria-label')).toBe('Colorado Rockies')
    expect(new URLSearchParams(window.location.search).get('team')).toBe('MLB-colorado-rockies')
    expect(new URLSearchParams(window.location.search).get('view')).toBe('map')
  })

  it('a shared link opens that mode with the card open', () => {
    window.history.replaceState(null, '', '/?view=map&team=WNBA-LAS')
    home()
    expect(stage().dataset.view).toBe('map')
    expect(card()?.getAttribute('aria-label')).toBe('Los Angeles Sparks')
  })

  it('every mark is clickable in both modes', () => {
    home()
    for (const v of ['chart', 'map']) {
      key(v[0])
      const marks = [...document.querySelectorAll<HTMLElement>('.stage .mark-btn')]
      expect(marks.every((m) => m.tagName === 'BUTTON' && m.tabIndex === 0 && m.getAttribute('aria-hidden') === null)).toBe(true)
      fireEvent.click(mark('Seattle Torrent'))
      expect(card()?.getAttribute('aria-label')).toBe('Seattle Torrent')
      key('Escape')
      expect(card()).toBeNull()
    }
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
    expect(within(stage()).getByText('Location not added yet')).toBeTruthy()
    const rowYs = ['Los Angeles Sparks', 'Boston Fleet', 'Vegas Vanguards'].map((n) => xy(mark(n))[1])
    expect(Math.max(...rowYs) - Math.min(...rowYs)).toBeLessThan(30) // one band along the bottom
    expect(rowYs[0]).toBeGreaterThan(xy(mark('Miami Marlins'))[1])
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

  it('hover shows a tooltip with name, league, score and band', () => {
    home()
    fireEvent.mouseEnter(mark('Colorado Rockies'))
    expect(within(stage()).getByRole('status').textContent).toMatch(/Colorado Rockies · MLB96 · Doomed/)
  })

  it('marks are 28px with one league shown, 20px with all', () => {
    home()
    const w = () => mark('Kansas City Royals').querySelector('svg')!.style.width
    expect(w()).toBe('20px')
    fireEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: /^MLB$/ }))
    expect(w()).toBe('28px')
    expect(document.querySelector<HTMLElement>('.stage .mark-btn[aria-label^="Boston Fleet,"]')!.style.opacity).toBe('0')
  })

  it('the featured team is labelled until you pick your own; search picks yours and it is remembered', () => {
    home()
    expect(within(stage()).getByText(/· Featured/)).toBeTruthy()
    fireEvent.change(within(screen.getByRole('banner')).getByRole('combobox'), { target: { value: 'Rockies' } })
    fireEvent.mouseDown(screen.getByRole('option', { name: /Colorado Rockies/ }))
    expect(within(stage()).queryByText(/· Featured/)).toBeNull()
    expect(mark('Colorado Rockies').classList.contains('big')).toBe(true)
    expect(card()?.getAttribute('aria-label')).toBe('Colorado Rockies')
    expect(localStorage.getItem('doom-your-team')).toBe('MLB-colorado-rockies')
    cleanup()
    home()
    expect(mark('Colorado Rockies').classList.contains('big')).toBe(true)
  })

  it('browsing opens the card without changing your team; "Make this my team" does', () => {
    localStorage.setItem('doom-your-team', 'MLB-colorado-rockies')
    home()
    fireEvent.click(mark('Boston Fleet'))
    expect(localStorage.getItem('doom-your-team')).toBe('MLB-colorado-rockies')
    fireEvent.click(screen.getByRole('button', { name: 'Make this my team' }))
    expect(localStorage.getItem('doom-your-team')).toBe('PWHL-BOS')
    expect(within(card()!).getByText('Your team')).toBeTruthy()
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

  it('a region click filters in Map mode, carries over to Chart, and the chip clears it', () => {
    home()
    key('m')
    const region = [...stage().querySelectorAll('path.region')].find((p) => p.querySelector('title')?.textContent?.startsWith('New York'))!
    expect(stage().querySelectorAll('path.region').length).toBe(23)
    act(() => { fireEvent.click(region) })
    expect(mark('Colorado Rockies').style.opacity).toBe('0.15')
    expect(mark('New York Yankees').style.opacity).toBe('1')
    key('c')
    expect(mark('Colorado Rockies').style.opacity).toBe('0.15')
    fireEvent.click(screen.getByRole('button', { name: 'Clear region filter: New York' }))
    expect(mark('Colorado Rockies').style.opacity).toBe('1')
  })

  it('the map legend explains the colours', () => {
    home()
    expect(within(stage()).getByText('Bright future')).toBeTruthy()
    expect(within(stage()).getByText('No teams nearby')).toBeTruthy()
  })
})
