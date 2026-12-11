// Where every team mark sits in each stage mode. Pure functions of the teams, the stage size and the mark size, so the
// same marks (keyed by team_id) can glide between modes. Nothing here names a league or a team.
import { geoConicConformal, geoPath, type GeoProjection } from 'd3-geo'
import { scaleLinear } from 'd3-scale'
import type { Feature, Polygon } from 'geojson'
import type { Model, Team } from './model'

export interface Pos {
  x: number
  y: number
  cluster: number // teams sharing the spot (expansion cluster on the chart, metro on the map); 1 = alone
  anchor?: [number, number] // map: where the team really is, when its mark had to move off it (leader line + dot)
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
function fan(ids: string[], pts: Map<string, [number, number]>, near: number, step: number, minR = 0) {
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
    const r = n === 1 ? 0 : Math.max(minR, n === 2 ? step / 2 : step / (2 * Math.sin(Math.PI / n)))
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

/**
 * Spread mode (the zoomed map, as the Doom Map did): each crowded group sits evenly round a ring, every team in the
 * slot nearest its real direction (so leader lines do not cross), and a mark that moved off its spot keeps its anchor.
 */
const LEADER_MIN = 6
const toSpread = (clusters: ReturnType<typeof fan>, pts: Map<string, [number, number]>, pos: Map<string, Pos>) => {
  for (const m of clusters) {
    const n = m.g.length
    const ang = (id: string) => Math.atan2(pts.get(id)![1] - m.home[1], pts.get(id)![0] - m.home[0])
    const order = n === 1 ? m.g : [...m.g].sort((a, b) => ang(a) - ang(b) || a.localeCompare(b))
    const a0 = n === 1 ? 0 : ang(order[0])
    order.forEach((id, i) => {
      const a = a0 + (2 * Math.PI * i) / n
      const x = m.c[0] + m.r * Math.cos(a)
      const y = m.c[1] + m.r * Math.sin(a)
      const home = pts.get(id)!
      const moved = Math.hypot(x - home[0], y - home[1]) > LEADER_MIN
      pos.set(id, { x, y, cluster: n, ...(moved ? { anchor: home } : {}) })
    })
  }
}

/** Marks on the chart may overlap by this share of their size at most, so every logo stays readable. */
export const CHART_OVERLAP = 0.12

/**
 * Nudge crowded chart marks apart: overlapping pairs push each other off, while a spring pulls each mark back towards
 * where it started (its true spot, or its place in an expansion fan; the pull stops halfway, so crowds always finish
 * apart). Marks stay inside the plot. A mark that ends up off its true spot keeps that as an anchor, for the leader
 * line and dot that show where it really is.
 */
function declutter(ids: string[], pos: Map<string, Pos>, truth: Map<string, [number, number]>, size: number, plot: Layout['plot'], fixedX = new Set<string>()) {
  const need = size * (1 - CHART_OVERLAP)
  const start = ids.map((id) => [fixedX.has(id) ? truth.get(id)![0] : pos.get(id)!.x, pos.get(id)!.y])
  const p = start.map((q) => [...q])
  for (let it = 0; it < 300; it++) {
    let moved = false
    for (let i = 0; i < p.length; i++)
      for (let j = i + 1; j < p.length; j++) {
        const bothFixed = fixedX.has(ids[i]) && fixedX.has(ids[j])
        const pairNeed = bothFixed ? size : need
        let dx = p[j][0] - p[i][0]
        let dy = p[j][1] - p[i][1]
        let d = Math.hypot(dx, dy)
        if (d >= pairNeed) continue
        if (d < 0.01) {
          // the same spot: part them along a fixed direction per pair, so the layout is the same on every render
          const a = (i * 2.399 + j) % (2 * Math.PI)
          dx = bothFixed ? 0 : Math.cos(a)
          dy = bothFixed ? 1 : Math.sin(a)
          d = 1
        }
        const push = (pairNeed - d) / 2 + 0.01
        p[i][0] -= (dx / d) * push
        p[i][1] -= (dy / d) * push
        p[j][0] += (dx / d) * push
        p[j][1] += (dy / d) * push
        moved = true
      }
    if (it < 150)
      p.forEach((q, i) => {
        q[0] += (start[i][0] - q[0]) * 0.05
        q[1] += (start[i][1] - q[1]) * 0.05
      })
    for (const [i, q] of p.entries()) {
      q[0] = fixedX.has(ids[i]) ? truth.get(ids[i])![0] : Math.min(Math.max(q[0], plot.l), plot.r)
      q[1] = Math.min(Math.max(q[1], plot.t), plot.b)
    }
    if (!moved && it >= 150) break
  }
  ids.forEach((id, i) => {
    const h = truth.get(id)!
    const [x, y] = p[i]
    const moved = Math.hypot(x - h[0], y - h[1]) > Math.max(LEADER_MIN, size / 4)
    pos.set(id, { ...pos.get(id)!, x, y, ...(moved ? { anchor: h } : {}) })
  })
}

/**
 * Chart mode: x = standing, y = score (100 at the bottom, by the origin). Touching expansion teams fan out, then crowded
 * marks are nudged apart (with leader lines to their true spots); unscored teams go in a bottom row.
 */
export function chartLayout(model: Model, teams: Team[], W: number, H: number, size: number): Layout {
  const pos = new Map<string, Pos>()
  const placed = teams.filter((t) => model.score(t) !== null && model.standing(t) !== null)
  const rest = teams.filter((t) => !placed.includes(t)).sort((a, b) => a.league.localeCompare(b.league) || a.name.localeCompare(b.name))
  const band = rowBand(rest.length, W, size, 16)
  const plot = { l: 56, r: W - 24, t: 30 + size / 2, b: H - 44 - band.height } // top margin holds two quadrant labels
  const x = scaleLinear().domain([0, 100]).range([plot.l, plot.r])
  const y = scaleLinear().domain([1, 100]).range([plot.t, plot.b])
  const pts = new Map(placed.map((t) => [t.id, [x(model.standing(t)!), y(model.score(t)!)] as [number, number]]))
  for (const t of placed) pos.set(t.id, { x: pts.get(t.id)![0], y: pts.get(t.id)![1], cluster: 1 })
  // expansion teams share an estimated record; spread the ones whose marks touch (per league)
  for (const lg of new Set(placed.filter((t) => t.expansion).map((t) => t.league))) {
    const ids = placed.filter((t) => t.expansion && t.league === lg).map((t) => t.id)
    toPos(fan(ids, pts, size, size + GAP).filter((c) => c.g.length > 1), pos)
  }
  // New PWHL teams without a record stay on the x=0 rail; separate overlapping logos vertically.
  const fixedX = new Set(placed.filter((t) => t.league === 'PWHL' && t.expansion && model.winPct(t) === null).map((t) => t.id))
  declutter(placed.map((t) => t.id), pos, pts, size, plot, fixedX)
  return { pos, plot, row: placeRow(rest, pos, W, H, size, 16, 'notScored') }
}

// the part of North America with teams (same crop as ADAM-DATA/map)
const CROP: Polygon = { type: 'Polygon', coordinates: [[[-127, 24], [-128, 56], [-60, 56], [-52, 47], [-66, 24], [-127, 24]]] }

/** A zoom of the map: screen point = k * (point at the whole-map view) + (x, y). */
export interface Camera {
  k: number
  x: number
  y: number
}
export const WHOLE_MAP: Camera = { k: 1, x: 0, y: 0 }
/**
 * The camera part way (t in 0..1) from a to b. Linear in k and offset, so every map point moves in a straight line at
 * the same eased pace as the marks (which CSS moves straight from spot to spot): layers and marks stay together.
 */
export const lerpCamera = (a: Camera, b: Camera, t: number): Camera =>
  t >= 1 ? b : { k: a.k + (b.k - a.k) * t, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }

export const cameraKey = (c: Camera) => `${c.k.toFixed(3)},${c.x.toFixed(1)},${c.y.toFixed(1)}`

/** Height of the bottom row the map leaves for teams without a location. */
export const mapRowHeight = (teams: Team[], W: number, size: number) =>
  rowBand(teams.filter((t) => t.lat === null || t.lon === null).length, W, size, 16).height

/** The map projection for a stage, leaving room for the "location not added yet" row, zoomed by `cam`. */
export function mapProjection(W: number, H: number, rowHeight: number, cam: Camera = WHOLE_MAP): GeoProjection {
  const p = geoConicConformal().parallels([30, 52]).rotate([96, 0]).fitExtent([[16, 16], [W - 16, H - 16 - rowHeight]], CROP)
  if (cam.k === 1 && cam.x === 0 && cam.y === 0) return p
  const [tx, ty] = p.translate()
  return p.scale(p.scale() * cam.k).translate([tx * cam.k + cam.x, ty * cam.k + cam.y])
}

/**
 * The whole map with the bottom `inset` px taken (the team panel): zoomed out about the top centre just enough that the
 * mapped area ends above it. Nothing taken: the whole map as it is.
 */
export function frameCamera(W: number, H: number, rowHeight: number, inset: number): Camera {
  if (inset <= 0) return WHOLE_MAP
  const [[, y0], [, y1]] = geoPath(mapProjection(W, H, rowHeight)).bounds(CROP)
  const bottom = H - rowHeight - inset - 16
  if (W <= 1100) {
    // A tall mobile preview can cover the original vertically centered map.
    // Fit the map into the remaining top strip rather than anchoring its old top edge.
    const top = 16
    const k = Math.min(1, Math.max(0.05, (bottom - top) / (y1 - y0)))
    return {k: +k.toFixed(3), x: Math.round((W / 2) * (1 - k)), y: Math.round(top - y0 * k)}
  }
  if (y1 <= bottom) return WHOLE_MAP
  const k = Math.max(0.4, (bottom - y0) / (y1 - y0))
  return { k: +k.toFixed(3), x: Math.round((W / 2) * (1 - k)), y: Math.round(y0 * (1 - k)) }
}

const PAD_MI = 150 // frame padding round a region's teams (as the Doom Map)
const MIN_ZOOM = 1.85
const MAX_ZOOM = 8

/**
 * The camera that frames one region (the Doom Map's rule): its teams padded ~150 miles on every side, so the region
 * outline and its dimmed neighbours stay in view; a region without teams frames its own shape.
 */
export function regionCamera(W: number, H: number, rowHeight: number, teams: Team[], shape: Feature | undefined, inset = 0): Camera {
  const base = mapProjection(W, H, rowHeight)
  const Hm = H - rowHeight - inset // the part of the stage left above the row (and the team panel, when open)
  if (W <= 950) {
    // Frame the whole outline together with the visible team locations.
    const points = teams.flatMap(({ lat, lon }) => lat === null || lon === null ? [] : [base([lon, lat])]).filter((point) => point !== null)
    if (shape) {
      const bounds = geoPath(base).bounds(shape)
      if (bounds.flat().every(Number.isFinite)) points.push(...bounds)
    }
    if (!points.length) return WHOLE_MAP
    const xs = points.map(([x]) => x)
    const ys = points.map(([, y]) => y)
    const left = Math.min(...xs), right = Math.max(...xs)
    const top = Math.min(...ys), bottom = Math.max(...ys)
    const k = Math.min(MAX_ZOOM,
      Math.max(1, W - 80) / Math.max(1, right - left),
      Math.max(1, Hm - 80) / Math.max(1, bottom - top))
    return { k, x: (W - k * (left + right)) / 2, y: (Hm - k * (top + bottom)) / 2 }
  }
  const pts: [number, number][] = []
  for (const t of teams) {
    if (t.lat === null || t.lon === null) continue
    const dLat = PAD_MI / 69.05
    const dLon = PAD_MI / (69.17 * Math.cos((t.lat * Math.PI) / 180))
    for (const [a, b] of [[0, 0], [dLon, 0], [-dLon, 0], [0, dLat], [0, -dLat]]) {
      const p = base([t.lon + a, t.lat + b])
      if (p) pts.push(p)
    }
  }
  let x0: number, y0: number, x1: number, y1: number
  if (pts.length) {
    x0 = Math.min(...pts.map((p) => p[0]))
    x1 = Math.max(...pts.map((p) => p[0]))
    y0 = Math.min(...pts.map((p) => p[1]))
    y1 = Math.max(...pts.map((p) => p[1]))
  } else if (shape) {
    const [[a, b], [c, d]] = geoPath(base).bounds(shape)
    x0 = Math.max(a, 0)
    y0 = Math.max(b, 0)
    x1 = Math.min(c, W)
    y1 = Math.min(d, Hm)
  } else return WHOLE_MAP
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const bw = Math.max(x1 - x0, W * 0.22)
  const bh = Math.max(y1 - y0, Hm * 0.22)
  const k = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, 0.96 * Math.min(W / bw, Hm / bh)))
  return { k: +k.toFixed(3), x: Math.round(W / 2 - k * cx), y: Math.round(Hm / 2 - k * cy) }
}

/**
 * Map mode: each team at its city; teams sharing a city fan into a tight cluster, clusters pushed apart a little.
 * With `spread` (zoomed in), crowded teams sit evenly round a wider ring with room for the dots at their real spots.
 */
export function mapLayout(
  teams: Team[], W: number, H: number, size: number, cam: Camera = WHOLE_MAP, rowSize = size, spread = false, inset = 0, framedTeams: ReadonlySet<string> | null = null,
): Layout & { proj: GeoProjection } {
  const pos = new Map<string, Pos>()
  const located = teams.filter((t) => t.lat !== null && t.lon !== null)
  const rest = teams.filter((t) => t.lat === null || t.lon === null).sort((a, b) => a.league.localeCompare(b.league) || a.name.localeCompare(b.name))
  const band = rowBand(rest.length, W, rowSize, 16) // the row keeps its size when zoomed, so the map does not shift
  const proj = mapProjection(W, H, band.height, cam)
  const pts = new Map<string, [number, number]>()
  for (const t of located) {
    const p = proj([t.lon!, t.lat!])
    if (p) pts.set(t.id, p)
  }
  const step = size + GAP
  const ids = [...pts.keys()].filter((id) => !framedTeams || framedTeams.has(id))
  const clusters = fan(ids, pts, spread ? size : size * 0.9, step, spread ? size * 0.85 : 0)
  // push overlapping clusters apart, pulled gently back home (as the Doom Map does)
  for (let it = 0; it < 400; it++) {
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
    // the pull home stops halfway, so crowded areas (bigger marks) always finish fully apart
    if (it < 200)
      for (const m of clusters) {
        m.c[0] += (m.home[0] - m.c[0]) * 0.02
        m.c[1] += (m.home[1] - m.c[1]) * 0.02
      }
    // keep on-screen clusters on the stage, above the bottom row (a crowded coast must not push marks onto it);
    // clusters whose real spot is off screen (zoomed in elsewhere) are left where they are
    const bottom = H - 16 - band.height
    for (const m of clusters) {
      if (m.home[0] < 0 || m.home[0] > W || m.home[1] < 0 || m.home[1] > H) continue
      m.c[0] = Math.min(Math.max(m.c[0], m.R), W - m.R)
      m.c[1] = Math.min(Math.max(m.c[1], m.R), bottom - m.R)
    }
    if (!moved) break
  }
  if (spread) toSpread(clusters, pts, pos)
  else toPos(clusters, pos)
  if (framedTeams) {
    const spacing = size + 8
    const margin = spacing / 2 + 8
    const available = H - inset - band.height
    const marks = ids.map((id) => {
      const mark = pos.get(id)!
      return {
        id, mark,
        x: Math.max(margin, Math.min(W - margin, mark.x)),
        y: Math.max(margin, Math.min(available - margin, mark.y)),
      }
    })
    const overlaps = marks.some((a, i) => marks.slice(i + 1).some((b) => Math.hypot(a.x - b.x, a.y - b.y) < spacing - 0.01))
    if (overlaps) {
      // In tight regions, snapping to the nearest free slot keeps each logo
      // selectable. Leader lines still show the teams' actual coordinates.
      const slots: {x: number; y: number}[] = []
      const columns = Math.max(1, Math.floor((W - 2 * margin) / spacing) + 1)
      const rows = Math.max(1, Math.floor((available - 2 * margin) / spacing) + 1)
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < columns; col++) {
          slots.push({x: W / 2 + (col - (columns - 1) / 2) * spacing,
            y: available / 2 + (row - (rows - 1) / 2) * spacing})
        }
      }
      if (slots.length >= marks.length) {
        for (const mark of marks) {
          slots.sort((a, b) => Math.hypot(mark.x - a.x, mark.y - a.y) - Math.hypot(mark.x - b.x, mark.y - b.y))
          const slot = slots.shift()!
          mark.x = slot.x
          mark.y = slot.y
        }
      }
    }
    for (const { id, mark, x, y } of marks) {
      if (x !== mark.x || y !== mark.y) pos.set(id, { ...mark, x, y, anchor: pts.get(id)! })
    }
  }
  return { pos, plot: { l: 16, r: W - 16, t: 16, b: H - 16 - band.height }, row: placeRow(rest, pos, W, H - inset, rowSize, 16, 'noLocation'), proj }
}
