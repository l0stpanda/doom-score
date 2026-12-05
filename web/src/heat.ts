// Doom heat surface, ported from ADAM-DATA/map/src/heat.js (the Doom Map), same maths and palette.
// Local outlook at a point = sum(w_i z_i) / sum(w_i), w_i = exp(-d_i^2 / 2 sigma^2), d = great-circle miles.
// Opacity rises smoothly with total weight, so land far from any team fades to the "no teams nearby" grey.
// Colour = the palette at the scale position of the local outlook; colour and grey are mixed in OKLab.
// S and W are computed on a coarse grid, blurred, upsampled bilinearly and dithered (no banding).
import P from './heatPalette.json'

export const HEAT = P

const RAD = Math.PI / 180
const EARTH_MI = 3958.8
type Vec3 = [number, number, number]

const toLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(c, 0), 1 / 2.4) - 0.055)
const hex = (h: string): Vec3 => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Vec3

function oklab([r0, g0, b0]: Vec3): Vec3 {
  const r = toLin(r0)
  const g = toLin(g0)
  const b = toLin(b0)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

function srgb8([L, a, b]: Vec3): Vec3 {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((v) => Math.round(Math.min(1, Math.max(0, toSrgb(v))) * 255)) as Vec3
}

/** Scale position in [0, 1] of a z value: 0 = bright future (zLo), 0.5 = league average, 1 = doomed (zHi). */
export const position = (z: number) =>
  z < 0 ? 0.5 * (1 - Math.max(z, P.zLo) / P.zLo) : 0.5 + (0.5 * Math.min(z, P.zHi)) / P.zHi

/** The palette colour for a z value. */
export const colorOfZ = (z: number) => P.lut[Math.round(position(z) * 255)]

/** z from a 1-100 score (score = 100 * Phi(z)); inverse normal CDF (Acklam), scores clamped to 0.5..99.5. */
export function zOfScore(score: number): number {
  const p = Math.min(0.995, Math.max(0.005, score / 100))
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239]
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572]
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
  const lo = 0.02425
  if (p < lo || p > 1 - lo) {
    const q = Math.sqrt(-2 * Math.log(p < lo ? p : 1 - p))
    const z = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
    return p < lo ? z : -z
  }
  const q = p - 0.5
  const r = q * q
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
}

/** 256 positions x 33 opacity levels, OKLab mix over grey, packed RGB. */
export function colorTable(greyHex: string): Uint8ClampedArray {
  const grey = oklab(hex(greyHex))
  const lut = P.lut.map((h) => oklab(hex(h)))
  const T = new Uint8ClampedArray(256 * 33 * 3)
  for (let i = 0; i < 256; i++)
    for (let a = 0; a <= 32; a++) {
      const u = a / 32
      T.set(srgb8(lut[i].map((v, k) => grey[k] + (v - grey[k]) * u) as Vec3), (i * 33 + a) * 3)
    }
  return T
}

export interface HeatTeam {
  lat: number
  lon: number
  z: number
}

function blur(arr: Float32Array, gw: number, gh: number, sig: number): Float32Array {
  const r = Math.ceil(sig * 2.5)
  const k: number[] = []
  let s = 0
  for (let i = -r; i <= r; i++) {
    const v = Math.exp((-i * i) / (2 * sig * sig))
    k.push(v)
    s += v
  }
  for (let i = 0; i < k.length; i++) k[i] /= s
  const tmp = new Float32Array(arr.length)
  const out = new Float32Array(arr.length)
  for (let j = 0; j < gh; j++)
    for (let i = 0; i < gw; i++) {
      let acc = 0
      for (let q = -r; q <= r; q++) acc += k[q + r] * arr[j * gw + Math.min(gw - 1, Math.max(0, i + q))]
      tmp[j * gw + i] = acc
    }
  for (let j = 0; j < gh; j++)
    for (let i = 0; i < gw; i++) {
      let acc = 0
      for (let q = -r; q <= r; q++) acc += k[q + r] * tmp[Math.min(gh - 1, Math.max(0, j + q)) * gw + i]
      out[j * gw + i] = acc
    }
  return out
}

/** Teams further than this add a weight below exp(-12.5) (5 sigma): left out of the sum. */
const CUT_MI = 5 * P.sigmaMi
const CUT_RAD = CUT_MI / EARTH_MI
const H_CUT = Math.sin(CUT_RAD / 2) ** 2 // the same cut on the haversine term

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5)

/**
 * The surface as RGBA pixels (width x height device px). invert: device px -> [lon, lat].
 * mask: alpha per pixel (land = 255), or null. Pure: runs in the heat worker as well as on the page.
 */
export function heatPixels(
  width: number,
  height: number,
  invert: (p: [number, number]) => [number, number] | null,
  teams: HeatTeam[],
  table: Uint8ClampedArray,
  mask: Uint8ClampedArray | null,
  step = 3,
  blurPx = 7.5, // smoothing in output pixels (the Doom Map's 2.5 cells of 3 px); halve it when painting at half size
) {
  const gw = Math.ceil(width / step) + 1
  const gh = Math.ceil(height / step) + 1
  const prepped = teams.map((t) => ({ phi: t.lat * RAD, lam: t.lon * RAD, cos: Math.cos(t.lat * RAD), z: t.z }))
  const two = 2 * P.sigmaMi * P.sigmaMi
  const S0 = new Float32Array(gw * gh)
  const W0 = new Float32Array(gw * gh)
  for (let j = 0; j < gh; j++)
    for (let i = 0; i < gw; i++) {
      const ll = invert([i * step, j * step])
      if (!ll || !isFinite(ll[0]) || !isFinite(ll[1])) continue
      const phi = ll[1] * RAD
      const lam = ll[0] * RAD
      const cphi = Math.cos(phi)
      let w = 0
      let s = 0
      for (const t of prepped) {
        // teams more than CUT_MI away weigh under exp(-12.5): skip them before any trigonometry
        if (Math.abs(t.phi - phi) > CUT_RAD) continue
        const h = Math.sin((t.phi - phi) / 2) ** 2 + cphi * t.cos * Math.sin((t.lam - lam) / 2) ** 2
        if (h > H_CUT) continue
        const d = 2 * EARTH_MI * Math.asin(Math.min(1, Math.sqrt(h)))
        const x = Math.exp((-d * d) / two)
        w += x
        s += x * t.z
      }
      S0[j * gw + i] = s
      W0[j * gw + i] = w
    }
  // the same smoothing in pixels whatever the grid step
  const S = blur(S0, gw, gh, blurPx / step)
  const W = blur(W0, gw, gh, blurPx / step)
  const px = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    const gy = y / step
    const j0 = Math.min(gh - 2, Math.floor(gy))
    const fy = gy - j0
    for (let x = 0; x < width; x++) {
      const k = y * width + x
      const ma = mask ? mask[k] : 255
      if (ma === 0) continue
      const gx = x / step
      const i0 = Math.min(gw - 2, Math.floor(gx))
      const fx = gx - i0
      const a = j0 * gw + i0
      const s = (S[a] * (1 - fx) + S[a + 1] * fx) * (1 - fy) + (S[a + gw] * (1 - fx) + S[a + gw + 1] * fx) * fy
      const w = (W[a] * (1 - fx) + W[a + 1] * fx) * (1 - fy) + (W[a + gw] * (1 - fx) + W[a + gw + 1] * fx) * fy
      const dd = BAYER[(y & 3) * 4 + (x & 3)]
      const ti = Math.min(255, Math.max(0, Math.round(position(w > 1e-9 ? s / w : 0) * 255 + dd)))
      const u = Math.min(1, Math.max(0, (w - P.w0) / (P.w1 - P.w0)))
      const al = u * u * u * (u * (6 * u - 15) + 10)
      const ai = Math.min(32, Math.max(0, Math.round(al * 32 + dd)))
      const o = (ti * 33 + ai) * 3
      const p = k * 4
      px[p] = table[o]
      px[p + 1] = table[o + 1]
      px[p + 2] = table[o + 2]
      px[p + 3] = ma
    }
  }
  return px
}
