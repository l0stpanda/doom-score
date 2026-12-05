// The heat paint itself (land mask + surface) for a job: shared by the worker and the on-page fallback.
import { geoPath } from 'd3-geo'
import { colorTable, heatPixels, type HeatTeam } from './heat'
import { mapProjection, type Camera } from './layout'
import type { Shape } from './regions'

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
  regions: Shape[] // the land the surface is masked to
  grey: string
  step: number
  blurPx: number
}

/** The land mask (alpha per device pixel) for a camera: the regions filled, on an OffscreenCanvas where there is one. */
export function landMask(job: Omit<HeatJob, 'id'>): Uint8ClampedArray | null {
  if (typeof OffscreenCanvas === 'undefined') return null
  const g = new OffscreenCanvas(job.cw, job.ch).getContext('2d')
  if (!g) return null
  g.scale(job.dpr, job.dpr)
  g.fillStyle = '#000'
  g.strokeStyle = '#000'
  g.lineWidth = 1.5
  g.lineJoin = 'round'
  const land = geoPath(mapProjection(job.W, job.H, job.rowHeight, job.cam), g as unknown as CanvasRenderingContext2D)
  g.beginPath()
  for (const f of job.regions) land(f)
  g.fill()
  g.stroke()
  const d = g.getImageData(0, 0, job.cw, job.ch).data
  const mask = new Uint8ClampedArray(job.cw * job.ch)
  for (let i = 0; i < mask.length; i++) mask[i] = d[i * 4 + 3]
  return mask
}

/** The surface for a job: RGBA pixels (cw x ch). */
export function heatFor(job: Omit<HeatJob, 'id'>, table = colorTable(job.grey)): Uint8ClampedArray {
  const proj = mapProjection(job.W, job.H, job.rowHeight, job.cam)
  return heatPixels(job.cw, job.ch, (p) => proj.invert!([p[0] / job.dpr, p[1] / job.dpr]), job.teams, table, landMask(job), job.step, job.blurPx)
}
