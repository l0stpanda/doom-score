// Runs heat-surface paints in a worker (heatWorker.ts), one at a time; falls back to the page where workers are missing.
import { heatFor, type HeatJob } from './heatPaint'

export type { HeatJob }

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

/** Paint a surface off the page; resolves with RGBA pixels (cw x ch). */
export function paintInWorker(job: Omit<HeatJob, 'id'>): Promise<Uint8ClampedArray> {
  const w = getWorker()
  if (!w) return Promise.resolve(heatFor(job))
  const id = next++
  return new Promise((resolve) => {
    waiting.set(id, resolve)
    w.postMessage({ ...job, id })
  })
}

// start the worker with the page, so the first paint does not wait for it to load
if (typeof window !== 'undefined' && typeof Worker !== 'undefined') getWorker()
