import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../src/App'
import { parseDataset } from '../src/data'
import { makeModel } from '../src/model'
import { contributionLabel, magnifiedContributionLimit, smallerContributionLimit } from '../src/contributionScale'

const dataset = () => parseDataset({scores:
  'league,team_id,team_name,season,doom_score_1yr,drive_1yr_Record,drive_1yr_Continuity,drive_1yr_Context,drive_1yr_Age,drive_1yr_Rebuild\n' +
  'NFL,A,Cleveland Browns,2026,51,-0.006222,0.018558,0.016807,0.004607,0\n' +
  'NFL,B,Comparison Team,2026,72,0.4,0.01,0,0,0\n' +
  'NFL,C,Buffalo Bills,2026,6,-1.5849,-0.0127,0.0168,0.0032,0\n'})
afterEach(() => {cleanup(); window.history.replaceState(null,'','/')})
const charts = () => [...document.querySelectorAll<HTMLElement>('.contribution-bars')]

describe('readable small contribution charts', () => {
  it('shows actual values and magnifies the Browns by100x without changing their score or contribution values', () => {
    window.history.replaceState(null,'','/team/A')
    render(<App dataset={dataset()} path="/team/A" />)
    const table = screen.getByRole('table', {name:'Why 51?'})
    expect(table.getAttribute('data-scale-limit')).toBe('2')
    const values = [...table.querySelectorAll('.effect-value')].map((el) => el.textContent)
    expect(values).toContain('+0.0186')
    expect(values).toContain('−0.0062')
    expect(values).toContain('0.0000')
    const width = parseFloat(table.querySelector<HTMLElement>('.bar')!.style.width)
    fireEvent.click(screen.getByRole('button',{name:'Magnify small effects'}))
    expect(table.getAttribute('data-scale-limit')).toBe('0.02')
    expect(parseFloat(table.querySelector<HTMLElement>('.bar')!.style.width)).toBeCloseTo(width * 100)
    expect([...table.querySelectorAll('.effect-value')].map((el) => el.textContent)).toEqual(values)
    expect(screen.getByRole('heading',{name:'Why 51?'})).toBeTruthy()
    expect(screen.getByText('Magnified 100×')).toBeTruthy()
    expect(screen.getByText(/The outlook is near league average/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button',{name:'Use standard scale'}))
    expect(table.getAttribute('data-scale-limit')).toBe('2')
  })

  it('uses the same scale for both compared teams and updates both controls together', () => {
    window.history.replaceState(null,'','/team/A?vs=B')
    render(<App dataset={dataset()} path="/team/A" />)
    expect(charts().map((el) => el.dataset.scaleLimit)).toEqual(['2','2'])
    fireEvent.click(screen.getAllByRole('button',{name:'Magnify small effects'})[0])
    expect(charts().map((el) => el.dataset.scaleLimit)).toEqual(['0.5','0.5'])
    expect(screen.getAllByRole('button',{name:'Use standard scale'})).toHaveLength(2)
    const other = screen.getByRole('article',{name:'Comparison Team'})
    expect(within(other).getByText('+0.4000')).toBeTruthy()
    fireEvent.click(within(other).getByRole('button',{name:'Use standard scale'}))
    expect(charts().map((el) => el.dataset.scaleLimit)).toEqual(['2','2'])
  })

  it('does not silently turn tiny nonzero effects into zeros', () => {
    expect(contributionLabel(0)).toBe('0.0000')
    expect(contributionLabel(0.000001)).toBe('+<0.0001')
    expect(contributionLabel(-0.000001)).toBe('−<0.0001')
  })

  it('selects rounded symmetric bounds that contain all compared values', () => {
    const model = makeModel(dataset(),'1yr')
    expect(magnifiedContributionLimit(model,[model.byId.get('A')!])).toBe(0.02)
    expect(magnifiedContributionLimit(model,[model.byId.get('A')!, model.byId.get('B')!])).toBe(0.5)
  })

  it('opens a separate small-effects view without removing Record from the Bills full chart', () => {
    window.history.replaceState(null,'','/team/C')
    render(<App dataset={dataset()} path="/team/C" />)
    const full = screen.getByRole('table',{name:'Why 6?'})
    const fullWidth = full.querySelector<HTMLElement>('.bar')!.style.width
    expect(screen.queryByRole('button',{name:'Magnify small effects'})).toBeNull()
    fireEvent.click(screen.getByRole('button',{name:'Inspect smaller effects'}))
    const detail = screen.getByRole('table',{name:'Smaller effects for Buffalo Bills'})
    expect(detail.getAttribute('data-scale-limit')).toBe('0.02')
    expect(within(detail).queryByRole('button',{name:'About Record'})).toBeNull()
    expect(within(detail).getByText('+0.0168')).toBeTruthy()
    expect(within(detail).getByText('−0.0127')).toBeTruthy()
    expect(parseFloat(detail.querySelector<HTMLElement>('.bar')!.style.width)).toBeCloseTo(42)
    expect(within(full).getByText('−1.5849')).toBeTruthy()
    expect(full.querySelector<HTMLElement>('.bar')!.style.width).toBe(fullWidth)
    expect(screen.getByRole('heading',{name:'Why 6?'})).toBeTruthy()
    fireEvent.click(screen.getByRole('button',{name:'Hide smaller effects'}))
    expect(screen.queryByRole('table',{name:'Smaller effects for Buffalo Bills'})).toBeNull()
  })

  it('shares the detail scale across compared teams, including the Browns', () => {
    const model = makeModel(dataset(),'1yr')
    expect(smallerContributionLimit(model,model.teams)).toBe(0.02)
    window.history.replaceState(null,'','/team/A?vs=C')
    render(<App dataset={dataset()} path="/team/A" />)
    screen.getAllByRole('button',{name:'Inspect smaller effects'}).forEach((button) => fireEvent.click(button))
    const details = [...document.querySelectorAll<HTMLElement>('.smaller-effects-bars')]
    expect(details.map((el) => el.dataset.scaleLimit)).toEqual(['0.02','0.02'])
    expect(screen.getByRole('table',{name:'Smaller effects for Cleveland Browns'})).toBeTruthy()
  })
})
