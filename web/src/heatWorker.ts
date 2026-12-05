// Paints the heat surface off the main thread (mask included), so zooming the map never freezes the page.
import { colorTable } from './heat'
import { heatFor, type HeatJob } from './heatPaint'

const tables = new Map<string, Uint8ClampedArray>()

self.onmessage = (e: MessageEvent<HeatJob>) => {
  const j = e.data
  const table = tables.get(j.grey) ?? tables.set(j.grey, colorTable(j.grey)).get(j.grey)!
  const px = heatFor(j, table)
  ;(self as unknown as Worker).postMessage({ id: j.id, px }, [px.buffer])
}
