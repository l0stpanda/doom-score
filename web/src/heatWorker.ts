// Paints the heat surface off the main thread, so zooming the map never freezes the page while it settles.
import { colorTable, heatPixels } from './heat'
import type { HeatJob } from './heatJob'
import { mapProjection } from './layout'

const tables = new Map<string, Uint8ClampedArray>()

self.onmessage = (e: MessageEvent<HeatJob>) => {
  const j = e.data
  const proj = mapProjection(j.W, j.H, j.rowHeight, j.cam)
  const table = tables.get(j.grey) ?? tables.set(j.grey, colorTable(j.grey)).get(j.grey)!
  const px = heatPixels(j.cw, j.ch, (p) => proj.invert!([p[0] / j.dpr, p[1] / j.dpr]), j.teams, table, j.mask, j.step)
  ;(self as unknown as Worker).postMessage({ id: j.id, px }, [px.buffer])
}
