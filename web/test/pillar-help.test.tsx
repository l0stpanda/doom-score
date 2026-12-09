import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { PILLARS } from '../src/config'
import { parseDataset } from '../src/data'
import { makeModel } from '../src/model'
import { pillarHelp } from '../src/pillarHelp'
import { StoreProvider } from '../src/StoreProvider'
import { WhyBars } from '../src/components/Pillars'

afterEach(cleanup)
function setup(league = 'NFL') {
  const model = makeModel(parseDataset({scores:
    `league,team_id,team_name,doom_score_1yr,drive_1yr_Record,drive_1yr_Rebuild,drive_1yr_Finances\n${league},test,Test Team,70,0.6,0,-0.2\n`}), '1yr')
  const team = model.byId.get('test')!
  render(<StoreProvider model={model}><WhyBars team={team} /></StoreProvider>)
}

describe('pillar explanations', () => {
  it('shows league-specific input definitions and model direction on hover without changing bars', () => {
    setup()
    const widths = [...document.querySelectorAll<HTMLElement>('.bar')].map((bar) => bar.style.width)
    const label = screen.getByRole('rowheader', {name:'Record'})
    expect(screen.queryByRole('tooltip')).toBeNull()
    fireEvent.mouseEnter(label)
    const tip = screen.getByRole('tooltip')
    expect(tip.textContent).toContain('NFL')
    expect(tip.textContent).toContain('passing efficiency')
    expect(tip.textContent).toContain('worse outlook')
    expect(screen.getByRole('button', {name:'About Record'}).getAttribute('aria-describedby')).toBe(tip.id)
    expect([...document.querySelectorAll<HTMLElement>('.bar')].map((bar) => bar.style.width)).toEqual(widths)
    fireEvent.mouseLeave(label)
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('supports keyboard focus, Escape and tap/click access', () => {
    setup()
    const finance = screen.getByRole('button', {name:'About Finances'})
    fireEvent.focus(finance)
    expect(screen.getByRole('tooltip').textContent).toContain('Previously published cap-room projections')
    expect(screen.getByRole('tooltip').textContent).toContain('better outlook')
    fireEvent.keyDown(finance, {key:'Escape'})
    expect(screen.queryByRole('tooltip')).toBeNull()
    expect(finance.getAttribute('aria-describedby')).toBeNull()
    fireEvent.click(finance)
    expect(screen.getByRole('tooltip')).toBeTruthy()
    fireEvent.blur(finance)
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('explains zero effects separately from unavailable data', () => {
    setup()
    const rebuild = screen.getByRole('button', {name:'About Rebuild'})
    fireEvent.click(rebuild)
    expect(screen.getByRole('tooltip').textContent).toContain('contributes zero')
    fireEvent.blur(rebuild)
    fireEvent.click(screen.getByRole('button', {name:'About Contracts'}))
    expect(screen.getByRole('tooltip').textContent).toContain('not collected for this NFL model')
    expect(screen.getByRole('tooltip').textContent).toContain('different from zero')
  })

  it('provides all eight definitions in every league without calling uncollected finances current cap space', () => {
    for (const league of ['NBA','NFL','MLB','NHL','WNBA','PWHL']) {
      for (const pillar of PILLARS) expect(pillarHelp(league,pillar).length).toBeGreaterThan(35)
    }
    expect(pillarHelp('NBA','Finances')).toContain('not current cap space')
    expect(pillarHelp('NHL','Finances')).toContain('not collected')
    expect(pillarHelp('WNBA','Continuity')).toContain('unavailable for current WNBA rows')
    expect(pillarHelp('PWHL','Record')).toContain('not standings points percentage')
  })
})
