// Where every team mark sits in each stage mode. Pure functions of the teams, the stage size and the mark size, so the
// same marks (keyed by team_id) can glide between modes. Nothing here names a league or a team.
import { geoConicConformal, type GeoProjection } from 'd3-geo'
import { scaleLinear } from 'd3-scale'
import type { Polygon } from 'geojson'
import type { Model, Team } from './model'

export interface Pos {
  x: number
  y: number
  cluster: number // teams sharing the spot (expansion cluster on the chart, metro on the map); 1 = alone
}

export interface Row {
  label: 'notScored' | 'noLocation'
  y: number // centre of the first line of marks
  top: number // where the row band starts (label sits just above the marks)
}

export interface Layout {
  pos: Map<string, Pos>
  plot: { l: number; r: number; t: number; b: number } // chart: axes box; map: projection box
  row: Row | null
}

const GAP = 3

/** A band of marks along the bottom: as many lines as needed, left to right. */
function rowBand(n: number, W: number, size: number, padX: number) {
  const step = size + GAP
  const perLine = Math.max(1, Math.floor((W - 2 * padX) / step))
  const lines = n === 0 ? 0 : Math.ceil(n / perLine)
  return { step, perLine, lines, height: lines === 0 ? 0 : lines * step + 22 }
}

function placeRow(teams: Team[], pos: Map<string, Pos>, W: number, H: number, size: number, padX: number, label: Row['label']): Row | null {
  if (teams.length === 0) return null
  const b = rowBand(teams.length, W, size, padX)
  const top = H - b.height
  const y0 = top + 18 + size / 2
  teams.forEach((t, i) => {
    const line = Math.floor(i / b.perLine)
    const col = i % b.perLine
    pos.set(t.id, { x: padX + size / 2 + col * b.step, y: y0 + line * b.step, cluster: 1 })
  })
  return { label, y: y0, top }
}

/** Points closer than `near` px join one group (chains included); each group is fanned round its centre. */
function fan(ids: string[], pts: Map<string, [number, number]>, near: number, step: number) {
  const parent = new Map(ids.map((i) => [i, i]))
  const root = (i: string): string => (parent.get(i) === i ? i : root(parent.get(i)!))
  for (let a = 0; a < ids.length; a++)
    for (let b = a + 1; b < ids.length; b++) {
      const p = pts.get(ids[a])!
      const q = pts.get(ids[b])!
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < near) parent.set(root(ids[b]), root(ids[a]))
    }
  const groups = new Map<string, string[]>()
  for (const i of ids) groups.set(root(i), [...(groups.get(root(i)) ?? []), i])
  const clusters = [...groups.values()].map((g) => {
    g.sort()
    const cx = g.reduce((s, i) => s + pts.get(i)![0], 0) / g.length
    const cy = g.reduce((s, i) => s + pts.get(i)![1], 0) / g.length
    const n = g.length
    const r = n === 1 ? 0 : n === 2 ? step / 2 : step / (2 * Math.sin(Math.PI / n))
    return { g, home: [cx, cy], c: [cx, cy], r, R: r + step / 2 }
  })
  return clusters
}

const toPos = (clusters: ReturnType<typeof fan>, pos: Map<string, Pos>) => {
  for (const m of clusters) {
    const n = m.g.length
    m.g.forEach((id, i) => {
      const a = -Math.PI / 2 + (2 * Math.PI * i) / n + (n === 2 ? Math.PI / 2 : 0)
      pos.set(id, { x: m.c[0] + m.r * Math.cos(a), y: m.c[1] + m.r * Math.sin(a), cluster: n })
    })
  }
}

/** Chart mode: x = standing, y = score. Touching expansion teams fan out; unscored teams go in a bottom row. */
export function chartLayout(model: Model, teams: Team[], W: number, H: number, size: number): Layout {
  const pos = new Map<string, Pos>()
  const placed = teams.filter((t) => model.score(t) !== null && model.standing(t) !== null)
  const rest = teams.filter((t) => !placed.includes(t)).sort((a, b) => a.league.localeCompare(b.league) || a.name.localeCompare(b.name))
  const band = rowBand(rest.length, W, size, 16)
  const plot = { l: 56, r: W - 24, t: 24 + size / 2, b: H - 44 - band.height }
  const x = scaleLinear().domain([0, 100]).range([plot.l, plot.r])
  const y = scaleLinear().domain([1, 100]).range([plot.b, plot.t])
  const pts = new Map(placed.map((t) => [t.id, [x(model.standing(t)!), y(model.score(t)!)] as [number, number]]))
  for (const t of placed) pos.set(t.id, { x: pts.get(t.id)![0], y: pts.get(t.id)![1], cluster: 1 })
  // expansion teams share an estimated record; spread the ones whose marks touch (per league)
  for (const lg of new Set(placed.filter((t) => t.expansion).map((t) => t.league))) {
    const ids = placed.filter((t) => t.expansion && t.league === lg).map((t) => t.id)
    toPos(fan(ids, pts, size, size + GAP).filter((c) => c.g.length > 1), pos)
  }
  return { pos, plot, row: placeRow(rest, pos, W, H, size, 16, 'notScored') }
}

// the part of North America with teams (same crop as ADAM-DATA/map)
const CROP: Polygon = { type: 'Polygon', coordinates: [[[-127, 24], [-128, 56], [-60, 56], [-52, 47], [-66, 24], [-127, 24]]] }

/** The map projection for a stage, leaving room for the "location not added yet" row. */
export function mapProjection(W: number, H: number, rowHeight: number): GeoProjection {
  return geoConicConformal().parallels([30, 52]).rotate([96, 0]).fitExtent([[16, 16], [W - 16, H - 16 - rowHeight]], CROP)
}

/** Map mode: each team at its city; teams sharing a city fan into a tight cluster, clusters pushed apart a little. */
export function mapLayout(teams: Team[], W: number, H: number, size: number): Layout & { proj: GeoProjection } {
  const pos = new Map<string, Pos>()
  const located = teams.filter((t) => t.lat !== null && t.lon !== null)
  const rest = teams.filter((t) => t.lat === null || t.lon === null).sort((a, b) => a.league.localeCompare(b.league) || a.name.localeCompare(b.name))
  const band = rowBand(rest.length, W, size, 16)
  const proj = mapProjection(W, H, band.height)
  const pts = new Map<string, [number, number]>()
  for (const t of located) {
    const p = proj([t.lon!, t.lat!])
    if (p) pts.set(t.id, p)
  }
  const step = size + GAP
  const clusters = fan([...pts.keys()], pts, size * 0.9, step)
  // push overlapping clusters apart, pulled gently back home (as the Doom Map does)
  for (let it = 0; it < 80; it++) {
    let moved = false
    for (let i = 0; i < clusters.length; i++)
      for (let j = i + 1; j < clusters.length; j++) {
        const a = clusters[i]
        const b = clusters[j]
        const dx = b.c[0] - a.c[0]
        const dy = b.c[1] - a.c[1]
        const d = Math.hypot(dx, dy) || 0.01
        const need = a.R + b.R + 2
        if (d < need) {
          const push = (need - d) / 2
          a.c[0] -= (dx / d) * push
          a.c[1] -= (dy / d) * push
          b.c[0] += (dx / d) * push
          b.c[1] += (dy / d) * push
          moved = true
        }
      }
    for (const m of clusters) {
      m.c[0] += (m.home[0] - m.c[0]) * 0.02
      m.c[1] += (m.home[1] - m.c[1]) * 0.02
    }
    if (!moved) break
  }
  toPos(clusters, pos)
  return { pos, plot: { l: 16, r: W - 16, t: 16, b: H - 16 - band.height }, row: placeRow(rest, pos, W, H, size, 16, 'noLocation'), proj }
}
