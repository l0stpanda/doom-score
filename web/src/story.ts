// Story sections in page order; the rail and the URL hash follow these ids. A section holds one or more steps.
import type { ScatterStage } from './components/QuadrantScatter'

export type Step = 'pick' | 'score' | `q-${ScatterStage}` | 'why' | 'map'
const SCATTER_STAGES: ScatterStage[] = ['a', 'b', 'c', 'd', 'e']

export const STORY_SECTIONS: { id: string; steps: Step[] }[] = [
  { id: 'pick', steps: ['pick'] },
  { id: 'score', steps: ['score'] },
  { id: 'quadrants', steps: SCATTER_STAGES.map((s) => `q-${s}` as Step) },
  { id: 'why', steps: ['why'] },
  { id: 'map', steps: ['map'] },
]

export const sectionOf = (step: Step) => STORY_SECTIONS.find((s) => s.steps.includes(step))!.id
