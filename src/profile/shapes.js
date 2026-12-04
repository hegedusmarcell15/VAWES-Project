// Avatar shapes: one closed SVG path per shape in a 100x100 box. The picture is masked with it,
// and rim frames use the same mask scaled in, so every frame follows the chosen shape.

const TAU = Math.PI * 2
const n = (value) => +value.toFixed(2)

/** A polygon with softened corners; `radius` is a number or one number per vertex. */
function roundedPolygon(points, radius) {
  const corners = points.map((point, i) => {
    const prev = points[(i - 1 + points.length) % points.length]
    const next = points[(i + 1) % points.length]
    const r = Array.isArray(radius) ? radius[i] : radius
    const toward = (target) => {
      const dx = target[0] - point[0]
      const dy = target[1] - point[1]
      const length = Math.hypot(dx, dy)
      const t = Math.min(0.5, r / length)
      return [point[0] + dx * t, point[1] + dy * t]
    }
    return { from: toward(prev), at: point, to: toward(next) }
  })
  let d = `M${n(corners[0].to[0])} ${n(corners[0].to[1])}`
  for (let i = 1; i <= corners.length; i++) {
    const { from, at, to } = corners[i % corners.length]
    d += `L${n(from[0])} ${n(from[1])}Q${n(at[0])} ${n(at[1])} ${n(to[0])} ${n(to[1])}`
  }
  return `${d}Z`
}

/** A smooth closed curve through sampled points (quadratic curves through the midpoints). */
function smoothClosed(points) {
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const start = mid(points[points.length - 1], points[0])
  let d = `M${n(start[0])} ${n(start[1])}`
  for (let i = 0; i < points.length; i++) {
    const end = mid(points[i], points[(i + 1) % points.length])
    d += `Q${n(points[i][0])} ${n(points[i][1])} ${n(end[0])} ${n(end[1])}`
  }
  return `${d}Z`
}

/** Points of a regular polygon around (cx, cy); angles in degrees, 0 = up. */
function regular(count, R, cx = 50, cy = 50, start = 0) {
  return Array.from({ length: count }, (_, i) => {
    const a = ((start + (360 / count) * i) * Math.PI) / 180
    return [cx + R * Math.sin(a), cy - R * Math.cos(a)]
  })
}

/** Alternating outer/inner points (stars and seals). */
function starPoints(count, outer, inner, cx = 50, cy = 50) {
  return Array.from({ length: count * 2 }, (_, i) => {
    const a = (Math.PI / count) * i
    const R = i % 2 ? inner : outer
    return [cx + R * Math.sin(a), cy - R * Math.cos(a)]
  })
}

/** Samples a polar radius function and scales the result to fit the box with a 1-unit margin. */
function polar(radiusAt, samples) {
  const raw = Array.from({ length: samples }, (_, i) => {
    const a = (TAU * i) / samples
    const r = radiusAt(a)
    return [r * Math.sin(a), -r * Math.cos(a)]
  })
  const reach = Math.max(...raw.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y))))
  const scale = 49 / reach
  return raw.map(([x, y]) => [50 + x * scale, 50 + y * scale])
}

const superellipse = (power, samples) => Array.from({ length: samples }, (_, i) => {
  const a = (TAU * i) / samples
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [50 + 50 * Math.sign(s) * Math.abs(s) ** (2 / power), 50 - 50 * Math.sign(c) * Math.abs(c) ** (2 / power)]
})

export const SHAPES = {
  circle: 'M50 0A50 50 0 1 1 50 100A50 50 0 1 1 50 0Z',
  squircle: smoothClosed(superellipse(3.3, 64)),
  tile: 'M22 0H78A22 22 0 0 1 100 22V78A22 22 0 0 1 78 100H22A22 22 0 0 1 0 78V22A22 22 0 0 1 22 0Z',
  hexagon: roundedPolygon(regular(6, 50), 9),
  octagon: roundedPolygon(regular(8, 50 / Math.cos(Math.PI / 8), 50, 50, 22.5), 8),
  pentagon: roundedPolygon(regular(5, 52, 50, 54), 9),
  diamond: roundedPolygon([[50, 0], [100, 50], [50, 100], [0, 50]], 11),
  shield: 'M50 2C63 9 79 11 93 10C96 10 97 11.5 97 14V45C97 71 78 89 50 99C22 89 3 71 3 45V14C3 11.5 4 10 7 10C21 11 37 9 50 2Z',
  star: roundedPolygon(starPoints(5, 52, 25, 50, 53), [7, 4, 7, 4, 7, 4, 7, 4, 7, 4]),
  burst: roundedPolygon(starPoints(8, 50, 41), 3.5),
  scallop: smoothClosed(polar((a) => 43 + 7 * Math.abs(Math.cos(6 * a)) ** 0.6, 192)),
  blob: smoothClosed(polar((a) => 46 + 2.8 * Math.sin(2 * a + 0.6) + 2.2 * Math.sin(3 * a + 2.1) + 1.3 * Math.sin(5 * a + 4), 72)),
  drop: 'M46.5 4.6Q50 0 53.5 4.6C66 20 92 41 92 61C92 84 73 99 50 99C27 99 8 84 8 61C8 41 34 20 46.5 4.6Z',
  leaf: 'M50 0H89A11 11 0 0 1 100 11V50A50 50 0 0 1 50 100H11A11 11 0 0 1 0 89V50A50 50 0 0 1 50 0Z',
  arch: 'M0 50A50 50 0 0 1 100 50V89A11 11 0 0 1 89 100H11A11 11 0 0 1 0 89Z',
  triangle: roundedPolygon([[50, 3], [98, 93], [2, 93]], 13),
}

const masks = new Map()

/** The shape as a CSS mask image: url("data:image/svg+xml,..."). Unknown ids use the circle. */
export function shapeMask(id) {
  const key = SHAPES[id] ? id : 'circle'
  if (!masks.has(key)) {
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'><path d='${SHAPES[key]}'/></svg>`
    masks.set(key, `url("data:image/svg+xml,${encodeURIComponent(svg)}")`)
  }
  return masks.get(key)
}

const outlines = new Map()

/**
 * `count` points evenly spaced along the shape's edge, in the 100x100 box (browser only; it
 * measures the path with an SVG element). Falls back to a circle if the path can't be measured.
 */
export function outline(id, count = 160) {
  const key = `${SHAPES[id] ? id : 'circle'}:${count}`
  if (outlines.has(key)) return outlines.get(key)
  let points
  try {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', SHAPES[id] ?? SHAPES.circle)
    const total = path.getTotalLength()
    points = Array.from({ length: count }, (_, i) => {
      const point = path.getPointAtLength((total * i) / count)
      return [point.x, point.y]
    })
  } catch {
    points = Array.from({ length: count }, (_, i) => [50 + 50 * Math.sin((TAU * i) / count), 50 - 50 * Math.cos((TAU * i) / count)])
  }
  outlines.set(key, points)
  return points
}
