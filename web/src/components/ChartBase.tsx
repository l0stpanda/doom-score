// Chart mode's base layer: axes, ticks at 0/50/100, dashed lines at 50/50, quadrant names just outside the plot's corners
// (above it and on the axis-title line below it), so team marks never cover them.
// The marks themselves live in the shared mark layer (Arena), so they can move between modes. When the plot's height
// changes with `glide` (the team panel opening or closing) the axes glide to it in step with the marks' CSS move.
import { scaleLinear } from 'd3-scale'
import { QUADRANTS } from '../config'
import { copy } from '../copy'
import { useGlide } from '../hooks'
import type { Layout } from '../layout'

export function ChartBase({ W, H, layout, glide = false }: { W: number; H: number; layout: Layout; glide?: boolean }) {
  // everything that depends on the plot's height is an offset from its bottom, so one glided number moves it all
  const dy = useGlide(layout.plot.b, glide) - layout.plot.b
  const plot = { ...layout.plot, b: layout.plot.b + dy }
  const row = layout.row && { ...layout.row, top: layout.row.top + dy }
  const x = scaleLinear().domain([0, 100]).range([plot.l, plot.r])
  const y = scaleLinear().domain([1, 100]).range([plot.t, plot.b]) // 100 at the origin
  const corner = (key: keyof typeof QUADRANTS, cx: number, cy: number, anchor: 'start' | 'end') => (
    <text x={cx} y={cy} textAnchor={anchor} className="quadrant-label">{QUADRANTS[key]}</text>
  )
  return (
    <svg className="chart-base" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
      <g className="layer-early">
        <line x1={plot.l} x2={plot.r} y1={plot.b} y2={plot.b} className="axis" />
        <line x1={plot.l} x2={plot.l} y1={plot.t} y2={plot.b} className="axis" />
        {[0, 50, 100].map((v) => (
          <text key={`x${v}`} x={x(v)} y={plot.b + 18} textAnchor="middle" className="tick-label">{v}</text>
        ))}
        {[1, 50, 100].map((v) => (
          <text key={`y${v}`} x={plot.l - 12} y={y(v)} textAnchor="end" dominantBaseline="central" className="tick-label">{v}</text>
        ))}
        <line x1={x(50)} x2={x(50)} y1={plot.t} y2={plot.b} className="fifty" />
        <line x1={plot.l} x2={plot.r} y1={y(50)} y2={y(50)} className="fifty" />
      </g>
      <g className="layer-late">
        <text x={(plot.l + plot.r) / 2} y={plot.b + 36} textAnchor="middle" className="axis-title">{copy.xAxis}</text>
        <text transform={`translate(14 ${(plot.t + plot.b) / 2}) rotate(-90)`} textAnchor="middle" className="axis-title">{copy.yAxis}</text>
        {corner('rising', plot.l, 18, 'start')}
        {corner('contender', plot.r, 18, 'end')}
        {W >= 520 && corner('doomedNow', plot.l, plot.b + 36, 'start')}
        {W >= 520 && corner('cliff', plot.r, plot.b + 36, 'end')}
        {row && <text x={16} y={row.top + 10} className="row-label">{copy.rows[row.label]}</text>}
      </g>
    </svg>
  )
}
