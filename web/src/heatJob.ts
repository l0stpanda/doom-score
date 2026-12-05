// Runs heat-surface paints in a worker (heatWorker.ts), one at a time; falls back to the page where workers are missing.
import { colorTable, heatPixels, type HeatTeam } from './heat'
import { mapProjection, type Camera } from './layout'

export interface HeatJob {
  id: number
  W: number
  H: number
  rowHeight: number
  cam: Camera
  dpr: number
  cw: number
  ch: number
  teams: HeatTeam[]
  mask: Uint8ClampedArray | null
  grey: string
  step: number
}

let worker: Worker | null | undefined
const waiting = new Map<number, (px: Uint8ClampedArray) => void>()
let next = 1

function getWorker(): Worker | null {
  if (worker !== undefined) return worker
  try {
    worker = new Worker(new URL('./heatWorker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ id: number; px: Uint8ClampedArray }>) => {
      waiting.get(e.data.id)?.(e.data.px)
      waiting.delete(e.data.id)
    }
  } catch {
    worker = null
  }
  return worker
}

/** Paint a surface; resolves with RGBA pixels (cw x ch). */
export function paintInWorker(job: Omit<HeatJob, 'id'>): Promise<Uint8ClampedArray> {
  const w = getWorker()
  if (!w) {
    const proj = mapProjection(job.W, job.H, job.rowHeight, job.cam)
    const px = heatPixels(job.cw, job.ch, (p) => proj.invert!([p[0] / job.dpr, p[1] / job.dpr]), job.teams, colorTable(job.grey), job.mask, job.step)
    return Promise.resolve(px)
  }
  const id = next++
  return new Promise((resolve) => {
    waiting.set(id, resolve)
    w.postMessage({ ...job, id }, job.mask ? [job.mask.buffer] : [])
  })
}
