// Small helpers shared by the profile canvas draws.
//
// Every draw is (g, w, h, t, signal, env):
//   g, w, h  - the 2D context and the canvas size in device pixels
//   t        - seconds
//   signal   - the shared music signal (level, kick, bins, live)
//   env      - { accent, cyan, pink, green, dpr, light, state }: colours as [r, g, b], whether the
//              page uses a light theme tone, and a per-canvas object for the draw's own particles

export const TAU = Math.PI * 2
export const WHITE = [255, 255, 255]

export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${Math.max(0, Math.min(1, a))})`

/** A slow wave the draws fall back to when nothing is playing. */
export const idle = (i, t) => 0.1 + 0.07 * Math.sin(t * 1.4 + i * 0.38) + 0.04 * Math.sin(t * 0.6 - i * 0.9)

/** Band i of the music, never quieter than the idle wave. */
export const bin = (signal, i, t) => Math.max(signal.bins[i] || 0, signal.live ? idle(i, t) * 0.5 : idle(i, t))

/** A repeatable random number generator, so particle layouts are the same on every load. */
export function seeded(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let x = Math.imul(s ^ (s >>> 15), 1 | s)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

/** A soft round glow drawn once and reused with drawImage. */
export function glowSprite(env, rgb) {
  env.sprites ??= new Map()
  const key = rgb.map((v) => v | 0).join(',')
  let sprite = env.sprites.get(key)
  if (!sprite) {
    sprite = document.createElement('canvas')
    sprite.width = sprite.height = 64
    const g = sprite.getContext('2d')
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    grad.addColorStop(0, rgba(mix(rgb, WHITE, 0.6), 1))
    grad.addColorStop(0.18, rgba(rgb, 0.75))
    grad.addColorStop(0.45, rgba(rgb, 0.22))
    grad.addColorStop(1, rgba(rgb, 0))
    g.fillStyle = grad
    g.fillRect(0, 0, 64, 64)
    env.sprites.set(key, sprite)
  }
  return sprite
}

/** Strokes a polyline in a few alpha steps (cheaper than one stroke per segment). */
export function fadingLine(g, points, alphaAt, steps = 10) {
  const per = Math.max(1, Math.ceil((points.length - 1) / steps))
  for (let start = 0; start < points.length - 1; start += per) {
    const end = Math.min(points.length - 1, start + per)
    g.globalAlpha = Math.max(0, Math.min(1, alphaAt((start + end) / 2 / (points.length - 1))))
    g.beginPath()
    g.moveTo(points[start][0], points[start][1])
    for (let j = start + 1; j <= end; j++) g.lineTo(points[j][0], points[j][1])
    g.stroke()
  }
  g.globalAlpha = 1
}
