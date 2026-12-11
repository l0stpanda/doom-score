// The landing page: pick one or two leagues, then the dashboard opens filtered to them with the first-visit tour.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { parseDataset } from '../src/data'

const fx = (f: string) => readFileSync(resolve(__dirname, 'fixtures', f), 'utf8')
const dataset = () =>
  parseDataset({
    scores: fx('scores_real.csv'),
    history: fx('doom_scores_mlb_nhl.csv'),
    comparables: fx('comparables_current.csv'),
    teams: fx('teams_current.csv'),
    logos: fx('logos.json'),
    topo: fx('regions.topo.json'),
  })

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  window.history.replaceState(null, '', '/')
  localStorage.clear()
  sessionStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  window.history.replaceState(null, '', '/')
})

const tile = (league: string) => screen.getByRole('button', { name: new RegExp(`^${league},`) })

describe('landing page', () => {
  it('lets you pick at most two leagues, then opens the dashboard filtered to them', () => {
    render(<App dataset={dataset()} path="/" landing />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Is your team doomed?')
    const go = screen.getByRole('button', { name: /Show me the doom/ })
    expect((go as HTMLButtonElement).disabled).toBe(true)

    fireEvent.click(tile('MLB'))
    fireEvent.click(tile('NHL'))
    fireEvent.click(tile('NBA')) // a third pick is refused
    expect(tile('MLB').getAttribute('aria-pressed')).toBe('true')
    expect(tile('NHL').getAttribute('aria-pressed')).toBe('true')
    expect(tile('NBA').getAttribute('aria-pressed')).toBe('false')
    expect(tile('NBA').getAttribute('aria-disabled')).toBe('true')

    fireEvent.click(go)
    expect(new URLSearchParams(window.location.search).get('leagues')).toBe('MLB,NHL')
    const chips = screen.getByRole('group', { name: 'Leagues' })
    const pressed = [...chips.querySelectorAll('button[aria-pressed="true"]')].map((b) => b.textContent?.slice(0, 3))
    expect(pressed).toEqual(['MLB', 'NHL'])
  })

  it('shows the tour once, and Skip ends it for good', () => {
    // jsdom lays nothing out: give every element a box so the tour finds its targets
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 10, left: 10, width: 100, height: 40, right: 110, bottom: 50, x: 10, y: 10, toJSON: () => ({}) } as DOMRect)
    vi.useFakeTimers()
    render(<App dataset={dataset()} path="/" landing />)
    fireEvent.click(tile('MLB'))
    fireEvent.click(screen.getByRole('button', { name: /Show me the doom/ }))
    act(() => { vi.runAllTimers() })
    vi.useRealTimers()
    expect(screen.getByRole('dialog', { name: 'Guided tour' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Skip tour' }))
    expect(screen.queryByRole('dialog', { name: 'Guided tour' })).toBeNull()
    expect(localStorage.getItem('doom-tour-done')).toBe('1')
  })

  it('runs the tour again whenever you come in from the landing page', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 10, left: 10, width: 100, height: 40, right: 110, bottom: 50, x: 10, y: 10, toJSON: () => ({}) } as DOMRect)
    localStorage.setItem('doom-tour-done', '1')
    vi.useFakeTimers()
    render(<App dataset={dataset()} path="/" landing />)
    fireEvent.click(tile('NFL'))
    fireEvent.click(screen.getByRole('button', { name: /Show me the doom/ }))
    act(() => { vi.runAllTimers() })
    vi.useRealTimers()
    expect(screen.getByRole('dialog', { name: 'Guided tour' })).toBeTruthy()
    expect(screen.queryByText(/Click on a team and try it out yourself/)).toBeNull()
  })

  it('the wordmark goes back to the base chart, not the landing page', () => {
    window.history.replaceState(null, '', '/?leagues=NBA&view=map')
    render(<App dataset={dataset()} path="/" landing />)
    fireEvent.click(screen.getByRole('link', { name: 'Doom Viz' }))
    expect(screen.queryByRole('button', { name: /Show me the doom/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Chart' }).getAttribute('aria-pressed')).toBe('true')
    expect(new URLSearchParams(window.location.search).get('leagues')).toBe('NBA')
  })

  it('is skipped when the link already says where to go', () => {
    window.history.replaceState(null, '', '/?leagues=NBA')
    render(<App dataset={dataset()} path="/" landing />)
    expect(screen.queryByRole('button', { name: /Show me the doom/ })).toBeNull()
  })
})
