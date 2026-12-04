// The guided story: text steps on the left, one sticky chart stage on the right (phones: stage on top).
// Native scrolling only. A step switches the stage when it reaches the middle of the screen (IntersectionObserver);
// every state also works when reached directly (hash, rail, search).
import { useEffect, useRef, useState } from 'react'
import { copy } from '../copy'
import type { Team } from '../model'
import { useStore } from '../store'
import { LeagueStrip } from './LeagueStrip'
import { PillarDrive } from './Pillars'
import { QuadrantScatter, type ScatterStage } from './QuadrantScatter'
import { Search } from './Search'

type Step = 'pick' | 'score' | `q-${ScatterStage}` | 'why'
const SCATTER_STAGES: ScatterStage[] = ['a', 'b', 'c', 'd', 'e']
/** Sections in page order; the rail and the URL hash follow these ids. */
export const STORY_SECTIONS: { id: string; steps: Step[] }[] = [
  { id: 'pick', steps: ['pick'] },
  { id: 'score', steps: ['score'] },
  { id: 'quadrants', steps: SCATTER_STAGES.map((s) => `q-${s}` as Step) },
  { id: 'why', steps: ['why'] },
]
const sectionOf = (step: Step) => STORY_SECTIONS.find((s) => s.steps.includes(step))!.id

/** The team the story is about: your team if scored, otherwise the featured team (with a note). */
function useStoryTeam(): { team: Team | null; note: string | null } {
  const { model, sel } = useStore()
  const picked = sel.yourTeam ? model.byId.get(sel.yourTeam) ?? null : null
  if (picked && model.score(picked) !== null) return { team: picked, note: null }
  const featured = model.featured()
  return { team: featured, note: picked && featured ? copy.story.fallback(picked.name, featured.name) : null }
}

function topPillarHeadline(team: Team, drives: [string, number | null][]): string {
  const pos = drives.filter((d): d is [string, number] => d[1] !== null && d[1] > 0).sort((a, b) => b[1] - a[1])
  return pos.length ? copy.story.whyHeadline(pos[0][0], team.name) : copy.story.whyNothing(team.name)
}

export function Story() {
  const { model, sel, dispatch } = useStore()
  const { team, note } = useStoryTeam()
  const initial = STORY_SECTIONS.find((s) => s.id === sel.section)?.steps[0] ?? 'pick'
  const [step, setStep] = useState<Step>(initial)
  const [league, setLeague] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)

  // the step in the middle of the screen drives the stage; the section drives the rail and the hash
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !root.current) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          if (e.target.id === 'explore') {
            dispatch({ type: 'section', id: 'explore' })
            continue
          }
          const s = (e.target as HTMLElement).dataset.step as Step
          setStep(s)
          dispatch({ type: 'section', id: sectionOf(s) })
        }
      },
      { rootMargin: '-45% 0px -45% 0px' },
    )
    root.current.querySelectorAll('[data-step]').forEach((el) => io.observe(el))
    const explore = document.getElementById('explore')
    if (explore) io.observe(explore)
    return () => io.disconnect()
  }, [dispatch])

  const choose = (t: Team) => {
    dispatch({ type: 'yourTeam', id: t.id })
    document.getElementById('score')?.scrollIntoView?.({ behavior: 'smooth' })
  }
  const skip = () => {
    const f = model.featured()
    if (f) choose(f)
  }
  const score = team ? model.score(team) : null
  const q = team ? model.quadrantName(team) : null

  const text: Record<Step, React.ReactNode> = {
    pick: (
      <>
        <h1>{copy.story.pickHeadline}</h1>
        <p className="lede">{copy.story.pickLine}</p>
      </>
    ),
    score: team && score !== null && (
      <>
        {note && <p className="note">{note}</p>}
        <h2>{copy.story.scoreHeadline(team.name, score, model.band(score).label)}</h2>
        <p className="lede">{copy.explainer}</p>
      </>
    ),
    'q-a': team && q && (
      <>
        <h2>{copy.story.quadHeadline(team.name, q)}</h2>
        <p className="lede">{copy.story.quadSteps.a}</p>
      </>
    ),
    'q-b': team && <p className="lede">{copy.story.quadSteps.b(team.league)}</p>,
    'q-c': <p className="lede">{copy.story.quadSteps.c}</p>,
    'q-d': <p className="lede">{copy.story.quadSteps.d}</p>,
    'q-e': <p className="lede">{copy.story.quadSteps.e}</p>,
    why: team && (
      <>
        <h2>{topPillarHeadline(team, model.drives(team))}</h2>
        <p className="lede">{copy.story.whyLine}</p>
      </>
    ),
  }

  const stage = (() => {
    if (step === 'pick')
      return (
        <div className="stage-pick">
          <Search large league={league} onPick={choose} />
          <div className="filter-bar" role="group" aria-label="Leagues">
            {model.leagues.map((l) => (
              <button key={l} type="button" className="chip" aria-pressed={league === l}
                onClick={() => setLeague(league === l ? null : l)}>
                {l}<span className="muted">{copy.leagueState[model.leagueState(l)]}</span>
              </button>
            ))}
          </div>
          <button type="button" className="link" onClick={skip}>{copy.story.skip}</button>
        </div>
      )
    if (!team) return null
    if (step === 'score') return <LeagueStrip league={team.league} focus={team} onPick={(t) => dispatch({ type: 'yourTeam', id: t.id })} />
    if (step === 'why') return <PillarDrive team={team} />
    return (
      <QuadrantScatter teams={model.teams.filter((t) => model.score(t) !== null)} stage={step.slice(2) as ScatterStage}
        focus={team} onPick={(t) => dispatch({ type: 'yourTeam', id: t.id })} />
    )
  })()

  return (
    <div className="story" ref={root}>
      <div className="steps">
        {STORY_SECTIONS.map((s) => (
          <section key={s.id} id={s.id} aria-label={copy.rail[s.id]}>
            {s.steps.map((st) => (
              <div key={st} className="step" data-step={st}>
                {text[st]}
              </div>
            ))}
          </section>
        ))}
      </div>
      <div className="stage" aria-live="polite">
        <div className={`stage-inner stage-${step.startsWith('q-') ? 'scatter' : step}`}>{stage}</div>
      </div>
    </div>
  )
}
