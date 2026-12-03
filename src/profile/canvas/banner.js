// Canvas draws for banner effects (fx-*) and banner borders (border-*). The canvas covers the
// whole banner; sizes are in device pixels, so line widths are multiplied by env.dpr.
import { TAU, WHITE, bin, glowSprite, mix, rgba, seeded } from './util.js'

const GOLD = [255, 196, 90]
const WARM = [255, 150, 70]

/** A tall vertical ray of light (used by the aurora curtains), cached per colour. */
function raySprite(env, rgb) {
  env.state.rays ??= new Map()
  const key = rgb.join(',')
  let sprite = env.state.rays.get(key)
  if (!sprite) {
    sprite = document.createElement('canvas')
    sprite.width = 1
    sprite.height = 256
    const g = sprite.getContext('2d')
    const grad = g.createLinearGradient(0, 256, 0, 0)
    grad.addColorStop(0, rgba(mix(rgb, WHITE, 0.5), 1))
    grad.addColorStop(0.06, rgba(rgb, 0.95))
    grad.addColorStop(0.35, rgba(rgb, 0.45))
    grad.addColorStop(1, rgba(rgb, 0))
    g.fillStyle = grad
    g.fillRect(0, 0, 1, 256)
    env.state.rays.set(key, sprite)
  }
  return sprite
}

/** An out-of-focus light: a soft disc with a slightly brighter rim. */
function bokehSprite(env, rgb) {
  env.state.bokeh ??= new Map()
  const key = rgb.map((v) => v | 0).join(',')
  let sprite = env.state.bokeh.get(key)
  if (!sprite) {
    sprite = document.createElement('canvas')
    sprite.width = sprite.height = 96
    const g = sprite.getContext('2d')
    const grad = g.createRadialGradient(48, 48, 0, 48, 48, 46)
    grad.addColorStop(0, rgba(rgb, 0.42))
    grad.addColorStop(0.8, rgba(rgb, 0.5))
    grad.addColorStop(0.92, rgba(mix(rgb, WHITE, 0.2), 0.6))
    grad.addColorStop(1, rgba(rgb, 0))
    g.fillStyle = grad
    g.beginPath()
    g.arc(48, 48, 46, 0, TAU)
    g.fill()
    env.state.bokeh.set(key, sprite)
  }
  return sprite
}

/** A small offscreen buffer for effects drawn at low resolution and scaled up (soft by nature). */
function buffer(env, name, w, h) {
  let canvas = env.state[name]
  if (!canvas || canvas.width !== w || canvas.height !== h) {
    canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    env.state[name] = canvas
  }
  return canvas
}

/** How big details are drawn: 1 on a full banner (1000 CSS px wide), smaller on swatches. */
const sizeOf = (w, env) => Math.min(1, Math.max(0.3, w / (1000 * env.dpr)))

/** Did the beat just fire? Tracks the previous kick per canvas. */
function beat(env, signal, threshold = 0.6) {
  const hit = signal.kick > threshold && (env.state.lastKick ?? 0) <= threshold
  env.state.lastKick = signal.kick
  return hit
}

/** Seconds since the previous frame, capped so a paused tab doesn't jump. */
function delta(env, t) {
  const dt = env.state.lastT == null ? 1 / 60 : Math.min(0.05, Math.max(0, t - env.state.lastT))
  env.state.lastT = t
  return dt
}

/** A jagged bolt between two points (midpoint displacement). */
function bolt(rnd, x0, y0, x1, y1, spread, depth = 6) {
  let points = [[x0, y0], [x1, y1]]
  let amount = spread
  for (let d = 0; d < depth; d++) {
    const next = [points[0]]
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]
      const [bx, by] = points[i]
      next.push([(ax + bx) / 2 + (rnd() - 0.5) * amount, (ay + by) / 2 + (rnd() - 0.5) * amount * 0.4], points[i])
    }
    points = next
    amount *= 0.55
  }
  return points
}

export const BANNER = {
  // Northern-light curtains over a dimmed sky. Ported from the approved look test.
  'fx-aurora'(g, w, h, t, signal, env) {
    const step = Math.max(1, Math.round(w / 700))
    const curtains = [
      { col: env.green, base: 0.5, amp: 0.11, sp: 0.23, ph: 0, a: 0.085 },
      { col: env.accent, base: 0.6, amp: 0.13, sp: 0.17, ph: 2.1, a: 0.09 },
      { col: env.pink, base: 0.42, amp: 0.08, sp: 0.29, ph: 4.2, a: 0.05 },
    ]
    const energy = 0.75 + signal.level * 0.7
    g.globalCompositeOperation = 'lighter'
    for (const c of curtains) {
      const sprite = raySprite(env, c.col)
      for (let x = 0; x < w; x += step) {
        const u = x / w
        const y = h * (c.base + c.amp * Math.sin(u * 5.2 + t * c.sp + c.ph) + c.amp * 0.45 * Math.sin(u * 13.1 - t * c.sp * 1.7 + c.ph * 2))
        const fold = 0.55 + 0.45 * Math.sin(u * 23 + t * 0.9 + c.ph) * Math.sin(u * 7.3 - t * 0.4)
        const band = signal.bins[Math.floor(u * 40)] || 0
        const height = h * (0.18 + 0.42 * fold) * (1 + band * 0.35 * energy)
        g.globalAlpha = c.a * (0.45 + 0.75 * fold) * energy
        g.drawImage(sprite, x, y - height, step + 0.6, height)
        g.globalAlpha = c.a * 1.6 * fold * energy
        g.drawImage(sprite, x, y - h * 0.03, step + 0.6, h * 0.045)
      }
    }
    g.globalAlpha = 1
    g.globalCompositeOperation = 'source-over'
    for (let i = 0; i < 40; i++) {
      const sx = (((i * 977) % 1000) / 1000) * w
      const sy = (((i * 613) % 1000) / 1000) * h * 0.55
      const twinkle = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * (1 + (i % 5) * 0.4) + i))
      g.fillStyle = `rgba(255,255,255,${0.35 * twinkle})`
      g.fillRect(sx, sy, 1.2 * env.dpr, 1.2 * env.dpr)
    }
  },

  // A glowing horizon line shaped by the song, with its reflection, a floor grid and sparks.
  // Ported from the approved look test.
  'fx-horizon'(g, w, h, t, signal, env) {
    const dpr = env.dpr * sizeOf(w, env)
    const base = h * 0.72
    const P = 56
    const pts = []
    for (let j = 0; j < P; j++) {
      const d = Math.abs(j - (P - 1) / 2) / ((P - 1) / 2)
      const v = bin(signal, Math.min(45, Math.floor(d * 46)), t) * (1 - d * 0.35)
      pts.push([(j / (P - 1)) * w, base - h * (0.015 + v * 0.4)])
    }
    const curve = () => {
      g.beginPath()
      g.moveTo(pts[0][0], pts[0][1])
      for (let j = 1; j < P - 1; j++) {
        const mx = (pts[j][0] + pts[j + 1][0]) / 2
        const my = (pts[j][1] + pts[j + 1][1]) / 2
        g.quadraticCurveTo(pts[j][0], pts[j][1], mx, my)
      }
      g.lineTo(pts[P - 1][0], pts[P - 1][1])
    }
    g.save()
    g.beginPath()
    g.rect(0, base, w, h - base)
    g.clip()
    g.strokeStyle = rgba(env.accent, 0.1)
    g.lineWidth = dpr
    for (let k = 1; k <= 7; k++) {
      const y = base + (h - base) * Math.pow(k / 7, 1.9)
      g.globalAlpha = 0.4 + k / 10
      g.beginPath()
      g.moveTo(0, y)
      g.lineTo(w, y)
      g.stroke()
    }
    g.globalAlpha = 0.7
    for (let k = -12; k <= 12; k++) {
      g.beginPath()
      g.moveTo(w / 2 + k * w * 0.012, base)
      g.lineTo(w / 2 + k * w * 0.16, h)
      g.stroke()
    }
    g.globalAlpha = 1
    g.restore()
    const fill = g.createLinearGradient(0, base - h * 0.45, 0, base)
    fill.addColorStop(0, rgba(env.accent, 0.34))
    fill.addColorStop(1, rgba(env.accent, 0))
    curve()
    g.lineTo(w, base)
    g.lineTo(0, base)
    g.closePath()
    g.fillStyle = fill
    g.fill()
    const line = g.createLinearGradient(0, 0, w, 0)
    line.addColorStop(0, rgba(env.pink, 0))
    line.addColorStop(0.15, rgba(env.pink, 1))
    line.addColorStop(0.35, rgba(env.accent, 1))
    line.addColorStop(0.5, rgba(mix(env.cyan, WHITE, 0.35), 1))
    line.addColorStop(0.65, rgba(env.accent, 1))
    line.addColorStop(0.85, rgba(env.pink, 1))
    line.addColorStop(1, rgba(env.pink, 0))
    g.strokeStyle = line
    g.lineJoin = 'round'
    g.lineCap = 'round'
    g.globalCompositeOperation = 'lighter'
    for (const [lw, a] of [[12, 0.07], [5, 0.2], [1.8, 1]]) {
      g.globalAlpha = a
      g.lineWidth = lw * dpr
      curve()
      g.stroke()
    }
    g.save()
    g.beginPath()
    g.rect(0, base, w, h - base)
    g.clip()
    g.translate(0, base * 2)
    g.scale(1, -1)
    g.globalAlpha = 0.16
    g.lineWidth = 3 * dpr
    curve()
    g.stroke()
    g.restore()
    const st = env.state
    st.sparks ??= []
    for (let j = 4; j < P - 4; j += 2) {
      const lift = base - pts[j][1]
      if (lift > h * 0.2 && Math.random() < 0.05 + signal.kick * 0.2) st.sparks.push({ x: pts[j][0], y: pts[j][1], vy: -(0.4 + Math.random()) * dpr, life: 1 })
    }
    st.sparks = st.sparks.filter((p) => (p.life -= 0.012) > 0)
    g.fillStyle = rgba(mix(env.cyan, WHITE, 0.5), 1)
    for (const p of st.sparks) {
      p.y += p.vy
      g.globalAlpha = p.life * 0.9
      g.beginPath()
      g.arc(p.x, p.y, 1.3 * dpr, 0, TAU)
      g.fill()
    }
    g.globalAlpha = 1
  },

  // Full-width spectrum bars along the bottom, with slowly falling peak caps.
  'fx-equalizer'(g, w, h, t, signal, env) {
    const dpr = env.dpr * sizeOf(w, env)
    const N = Math.max(24, Math.min(72, Math.round(w / (16 * dpr))))
    const gap = Math.max(1, 3 * dpr)
    const bw = (w - gap * (N + 1)) / N
    const st = env.state
    st.peaks ??= new Float32Array(N)
    if (st.peaks.length !== N) st.peaks = new Float32Array(N)
    const fill = g.createLinearGradient(0, h, 0, h * 0.3)
    fill.addColorStop(0, rgba(env.accent, 0.15))
    fill.addColorStop(0.5, rgba(env.accent, 0.75))
    fill.addColorStop(0.85, rgba(env.cyan, 0.9))
    fill.addColorStop(1, rgba(mix(env.cyan, WHITE, 0.5), 1))
    g.globalCompositeOperation = 'lighter'
    for (let i = 0; i < N; i++) {
      const v = bin(signal, Math.floor((i / N) * 56), t)
      const height = h * 0.62 * v
      const x = gap + i * (bw + gap)
      st.peaks[i] = Math.max(st.peaks[i] - 0.006, v)
      g.fillStyle = fill
      g.fillRect(x, h - height, bw, height)
      g.fillStyle = rgba(mix(env.cyan, WHITE, 0.6), 0.9)
      g.fillRect(x, h - h * 0.62 * st.peaks[i] - 2 * dpr, bw, 1.5 * dpr)
    }
    // soft glow over the bars
    g.globalAlpha = 0.25
    g.filter = 'blur(6px)'
    g.drawImage(g.canvas, 0, 0)
    g.filter = 'none'
    g.globalAlpha = 1
  },

  // A particle field flowing on a slow current; the beat blows it outward.
  'fx-particles'(g, w, h, t, signal, env) {
    const k = sizeOf(w, env)
    const dpr = env.dpr * k
    const st = env.state
    const count = Math.round(Math.min(320, (w * h) / (4200 * env.dpr * env.dpr)))
    if (!st.parts || st.parts.length !== count) {
      const rnd = seeded(5)
      st.parts = Array.from({ length: count }, () => ({ x: rnd() * w, y: rnd() * h, vx: 0, vy: 0, tint: rnd(), size: 0.6 + rnd() * 0.8 }))
    }
    const dt = delta(env, t)
    const burst = beat(env, signal)
    const cx = w / 2
    const cy = h / 2
    g.globalCompositeOperation = 'lighter'
    g.lineCap = 'round'
    for (const p of st.parts) {
      const angle = (Math.sin(p.x * 0.0035 / env.dpr + t * 0.2) + Math.cos(p.y * 0.006 / env.dpr - t * 0.15)) * Math.PI
      const speed = (34 + signal.level * 70) * dpr
      p.vx += (Math.cos(angle) * speed - p.vx) * 0.05
      p.vy += (Math.sin(angle) * speed - p.vy) * 0.05
      if (burst) {
        const dx = p.x - cx
        const dy = p.y - cy
        const d = Math.hypot(dx, dy) || 1
        p.vx += (dx / d) * 300 * dpr
        p.vy += (dy / d) * 300 * dpr
      }
      p.x = (((p.x + p.vx * dt) % w) + w) % w
      p.y = (((p.y + p.vy * dt) % h) + h) % h
      const col = mix(p.tint < 0.5 ? env.accent : p.tint < 0.8 ? env.cyan : env.pink, WHITE, 0.3)
      const tail = 0.16
      g.strokeStyle = rgba(col, 0.32)
      g.lineWidth = 1.4 * dpr * p.size
      g.beginPath()
      g.moveTo(p.x - p.vx * tail, p.y - p.vy * tail)
      g.lineTo(p.x, p.y)
      g.stroke()
      g.fillStyle = rgba(col, 0.9)
      g.beginPath()
      g.arc(p.x, p.y, 1.3 * dpr * p.size, 0, TAU)
      g.fill()
    }
  },

  // Hyperspace light streaks that speed up on the beat.
  'fx-warp'(g, w, h, t, signal, env) {
    const dpr = env.dpr
    const st = env.state
    const count = Math.round(Math.min(260, w / (6 * dpr)))
    const rnd = (st.rnd ??= seeded(9))
    const spawn = (p) => {
      p.x = (rnd() - 0.5) * 2
      p.y = (rnd() - 0.5) * 2
      p.z = 0.2 + rnd() * 0.8
      p.tint = rnd()
      return p
    }
    if (!st.stars || st.stars.length !== count) st.stars = Array.from({ length: count }, () => spawn({}))
    const dt = delta(env, t)
    const speed = 0.18 + signal.level * 0.5 + signal.kick * 0.9
    const cx = w / 2
    const cy = h / 2
    const scale = Math.max(w, h) * 0.5
    const k = sizeOf(w, env)
    g.globalCompositeOperation = 'lighter'
    g.lineCap = 'round'
    for (const p of st.stars) {
      p.z -= speed * dt
      if (p.z <= 0.02) {
        spawn(p)
        continue
      }
      const tz = p.z + 0.05 + speed * 0.25
      const x0 = cx + (p.x / tz) * scale * 0.2
      const y0 = cy + (p.y / tz) * scale * 0.2
      const x1 = cx + (p.x / p.z) * scale * 0.2
      const y1 = cy + (p.y / p.z) * scale * 0.2
      if (x1 < -50 || x1 > w + 50 || y1 < -50 || y1 > h + 50) {
        spawn(p)
        continue
      }
      const near = 1 - p.z
      const col = p.tint < 0.6 ? WHITE : p.tint < 0.85 ? env.cyan : env.accent
      const trail = g.createLinearGradient(x0, y0, x1, y1)
      trail.addColorStop(0, rgba(col, 0))
      trail.addColorStop(1, rgba(col, 0.2 + near * 0.8))
      g.strokeStyle = trail
      g.lineWidth = (0.6 + near * 2.2) * dpr * k
      g.beginPath()
      g.moveTo(x0, y0)
      g.lineTo(x1, y1)
      g.stroke()
    }
  },

  // Concentric rings zooming towards you; each ring takes the loudness of its band.
  'fx-tunnel'(g, w, h, t, signal, env) {
    const dpr = env.dpr * sizeOf(w, env)
    const N = 16
    const cx = w / 2 + Math.sin(t * 0.3) * w * 0.04
    const cy = h / 2 + Math.cos(t * 0.23) * h * 0.06
    const speed = 0.12 + signal.level * 0.12
    g.globalCompositeOperation = 'lighter'
    for (let i = 0; i < N; i++) {
      const z = ((i / N + t * speed) % 1 + 1) % 1
      const grow = z * z
      const rx = w * (0.04 + grow * 0.75)
      const ry = h * (0.08 + grow * 1.1)
      const v = bin(signal, Math.floor((1 - z) * 40), t)
      const col = mix(mix(env.accent, env.cyan, z), env.pink, Math.max(0, z - 0.7) * 2)
      g.strokeStyle = rgba(col, Math.min(1, z * 1.6) * (0.25 + v * 0.75) * (1 - grow * 0.5))
      g.lineWidth = (0.8 + z * 3 + v * 2) * dpr
      g.beginPath()
      g.ellipse(cx, cy, rx, ry, Math.sin(t * 0.2 + i) * 0.05, 0, TAU)
      g.stroke()
    }
    const sprite = glowSprite(env, mix(env.accent, WHITE, 0.4))
    g.globalAlpha = 0.6 + signal.level * 0.4
    const R = h * 0.18
    g.drawImage(sprite, cx - R, cy - R, R * 2, R * 2)
    g.globalAlpha = 1
  },

  // Layered liquid waves along the bottom; their height follows the music.
  'fx-waves'(g, w, h, t, signal, env) {
    const layers = [
      { col: env.accent, base: 0.66, amp: 0.07, k: 1.6, sp: 0.5, a: 0.3 },
      { col: env.cyan, base: 0.72, amp: 0.06, k: 2.3, sp: -0.7, a: 0.28 },
      { col: env.pink, base: 0.8, amp: 0.05, k: 3.1, sp: 0.9, a: 0.26 },
      { col: mix(env.accent, WHITE, 0.3), base: 0.87, amp: 0.04, k: 4.2, sp: -1.1, a: 0.3 },
    ]
    const swell = 0.6 + signal.level * 1.1
    const step = Math.max(4, Math.round(w / 160))
    g.globalCompositeOperation = 'lighter'
    layers.forEach((L, li) => {
      const band = bin(signal, 4 + li * 9, t)
      const fill = g.createLinearGradient(0, h * (L.base - L.amp * 2), 0, h)
      fill.addColorStop(0, rgba(L.col, L.a))
      fill.addColorStop(1, rgba(L.col, 0.02))
      const crest = []
      for (let x = 0; x <= w + step; x += step) {
        const u = x / w
        crest.push([x, h * (L.base - L.amp * swell * (0.6 + band) * (Math.sin(u * TAU * L.k + t * L.sp) * 0.7 + Math.sin(u * TAU * L.k * 2.3 - t * L.sp * 1.4) * 0.3))])
      }
      g.beginPath()
      g.moveTo(0, h)
      for (const [x, y] of crest) g.lineTo(x, y)
      g.lineTo(w, h)
      g.closePath()
      g.fillStyle = fill
      g.fill()
      g.beginPath()
      crest.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.strokeStyle = rgba(mix(L.col, WHITE, 0.45), 0.55)
      g.lineWidth = 1.2 * env.dpr * sizeOf(w, env)
      g.stroke()
    })
  },

  // Lightning flashing inside dark clouds on strong beats (and now and then without music).
  'fx-lightning'(g, w, h, t, signal, env) {
    const dpr = env.dpr * sizeOf(w, env)
    const st = env.state
    const clouds = buffer(env, 'clouds', Math.max(16, Math.round(w / 8)), Math.max(8, Math.round(h / 8)))
    if (!st.cloudsDrawn) {
      const c = clouds.getContext('2d')
      const rnd = seeded(13)
      for (let i = 0; i < 34; i++) {
        const x = rnd() * clouds.width
        const y = rnd() * clouds.height * 0.6
        const r = clouds.height * (0.25 + rnd() * 0.45)
        const grad = c.createRadialGradient(x, y, 0, x, y, r)
        grad.addColorStop(0, 'rgba(96,106,140,.62)')
        grad.addColorStop(1, 'rgba(96,106,140,0)')
        c.fillStyle = grad
        c.fillRect(0, 0, clouds.width, clouds.height)
      }
      st.cloudsDrawn = true
    }
    st.next ??= t + 1
    if (beat(env, signal, 0.7) || t > st.next) {
      const rnd = seeded(Math.floor(t * 1000))
      st.flash = { at: t, x: w * (0.15 + rnd() * 0.7), seed: Math.floor(rnd() * 1e6), strike: rnd() < 0.7 }
      st.next = t + 3 + rnd() * 4
    }
    const age = st.flash ? t - st.flash.at : 99
    const light = age < 0.6 ? Math.exp(-age * 7) * (age < 0.08 || (age > 0.14 && age < 0.2) ? 1 : 0.55) : 0
    g.globalAlpha = 0.85 + light * 0.15
    g.drawImage(clouds, Math.sin(t * 0.05) * w * 0.02, 0, w * 1.04, h)
    g.globalAlpha = 1
    if (light > 0.01) {
      g.globalCompositeOperation = 'lighter'
      const glow = g.createRadialGradient(st.flash.x, h * 0.2, 0, st.flash.x, h * 0.2, h * 0.9)
      glow.addColorStop(0, rgba(mix(env.accent, WHITE, 0.6), 0.55 * light))
      glow.addColorStop(1, rgba(env.accent, 0))
      g.fillStyle = glow
      g.fillRect(0, 0, w, h)
      if (st.flash.strike) {
        const rnd = seeded(st.flash.seed)
        const points = bolt(rnd, st.flash.x, h * 0.15, st.flash.x + (rnd() - 0.5) * h * 0.6, h * 0.98, h * 0.35)
        for (const [lw, a] of [[8, 0.12], [3, 0.4], [1.2, 1]]) {
          g.beginPath()
          points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
          g.strokeStyle = rgba(mix(env.accent, WHITE, 0.75), a * light)
          g.lineWidth = lw * dpr
          g.stroke()
        }
      }
    }
  },

  // Parallax stars at three depths, drifting slowly sideways.
  'fx-starfield'(g, w, h, t, signal, env) {
    const dpr = env.dpr * Math.max(0.6, sizeOf(w, env))
    const st = env.state
    const count = Math.round(Math.min(420, (w * h) / (1100 * env.dpr * env.dpr)))
    if (!st.stars || st.stars.length !== count) {
      const rnd = seeded(3)
      st.stars = Array.from({ length: count }, () => ({ x: rnd(), y: rnd(), d: rnd(), tw: 0.5 + rnd() * 2, ph: rnd() * TAU, tint: rnd() }))
    }
    g.globalCompositeOperation = 'lighter'
    const sprite = glowSprite(env, mix(env.cyan, WHITE, 0.5))
    for (const s of st.stars) {
      const depth = s.d < 0.6 ? 0 : s.d < 0.9 ? 1 : 2
      const speed = [0.004, 0.012, 0.03][depth]
      const x = ((((s.x - t * speed) % 1) + 1) % 1) * w
      const y = s.y * h
      const twinkle = 0.55 + 0.45 * Math.sin(t * s.tw + s.ph)
      const size = [1, 1.5, 2.2][depth] * dpr
      const col = s.tint < 0.7 ? WHITE : s.tint < 0.88 ? mix(env.cyan, WHITE, 0.4) : mix(env.accent, WHITE, 0.4)
      g.fillStyle = rgba(col, twinkle * [0.6, 0.85, 1][depth])
      g.fillRect(x - size / 2, y - size / 2, size, size)
      if (depth === 2) {
        g.globalAlpha = twinkle * 0.5
        g.drawImage(sprite, x - size * 4, y - size * 4, size * 8, size * 8)
        g.globalAlpha = 1
      }
    }
  },

  // Shooting stars every few seconds over a faint sky.
  'fx-meteors'(g, w, h, t, signal, env) {
    const dpr = env.dpr * sizeOf(w, env)
    const st = env.state
    for (let i = 0; i < 50; i++) {
      const sx = (((i * 911) % 1000) / 1000) * w
      const sy = (((i * 577) % 1000) / 1000) * h
      g.fillStyle = `rgba(255,255,255,${0.15 + 0.25 * (0.5 + 0.5 * Math.sin(t * (0.7 + (i % 4) * 0.3) + i))})`
      g.fillRect(sx, sy, dpr, dpr)
    }
    st.meteors ??= []
    st.next ??= t + 0.6
    const rnd = (st.rnd ??= seeded(17))
    if (t > st.next) {
      st.meteors.push({ at: t, x: w * (0.3 + rnd() * 0.8), y: -h * 0.1, vx: -(0.5 + rnd() * 0.3), vy: 0.32 + rnd() * 0.2, len: 0.18 + rnd() * 0.12, tint: rnd() })
      st.next = t + 1.2 + rnd() * 2.8
    }
    st.meteors = st.meteors.filter((m) => t - m.at < 2)
    g.globalCompositeOperation = 'lighter'
    g.lineCap = 'round'
    for (const m of st.meteors) {
      const age = t - m.at
      const x = m.x + m.vx * age * w * 0.6
      const y = m.y + m.vy * age * w * 0.6
      const tx = x - m.vx * m.len * w
      const ty = y - m.vy * m.len * w
      const col = m.tint < 0.5 ? mix(env.cyan, WHITE, 0.5) : mix(env.accent, WHITE, 0.5)
      const fade = Math.min(1, age * 4) * Math.max(0, 1 - age / 2)
      const trail = g.createLinearGradient(tx, ty, x, y)
      trail.addColorStop(0, rgba(col, 0))
      trail.addColorStop(1, rgba(col, 0.9 * fade))
      g.strokeStyle = trail
      g.lineWidth = 2 * dpr
      g.beginPath()
      g.moveTo(tx, ty)
      g.lineTo(x, y)
      g.stroke()
      const R = 6 * dpr
      g.globalAlpha = fade
      g.drawImage(glowSprite(env, col), x - R, y - R, R * 2, R * 2)
      g.globalAlpha = 1
    }
  },

  // Drifting out-of-focus city lights.
  'fx-bokeh'(g, w, h, t, signal, env) {
    const dpr = env.dpr * sizeOf(w, env)
    const st = env.state
    if (!st.lights) {
      const rnd = seeded(29)
      st.lights = Array.from({ length: 26 }, () => ({ x: rnd(), y: rnd(), r: 8 + rnd() * 34, sp: 0.004 + rnd() * 0.01, ph: rnd() * TAU, a: 0.25 + rnd() * 0.5, tint: rnd() }))
    }
    const palette = [env.accent, env.cyan, env.pink, [255, 190, 110]]
    g.globalCompositeOperation = 'lighter'
    for (const b of st.lights) {
      const x = ((((b.x + t * b.sp) % 1.2) + 1.2) % 1.2 - 0.1) * w
      const y = (b.y + Math.sin(t * 0.2 + b.ph) * 0.04) * h
      const R = b.r * dpr
      g.globalAlpha = b.a * (0.75 + 0.25 * Math.sin(t * 0.6 + b.ph))
      g.drawImage(bokehSprite(env, palette[Math.floor(b.tint * palette.length)]), x - R, y - R, R * 2, R * 2)
    }
    g.globalAlpha = 1
  },

  // Warm drifting lights across the banner.
  'fx-fireflies'(g, w, h, t, signal, env) {
    const dpr = env.dpr * sizeOf(w, env)
    const st = env.state
    if (!st.flies) {
      const rnd = seeded(31)
      st.flies = Array.from({ length: 42 }, () => ({ x: rnd(), y: rnd(), f: 0.3 + rnd() * 0.7, ph: rnd() * TAU, size: 0.6 + rnd() * 0.8 }))
    }
    const warm = mix([255, 210, 120], env.accent, 0.15)
    const sprite = glowSprite(env, warm)
    g.globalCompositeOperation = 'lighter'
    for (const p of st.flies) {
      const x = (p.x + Math.sin(t * 0.13 * p.f + p.ph) * 0.06 + Math.sin(t * 0.37 * p.f + p.ph * 2) * 0.02) * w
      const y = (p.y + Math.cos(t * 0.11 * p.f + p.ph) * 0.12) * h
      const blink = 0.12 + 0.88 * Math.max(0, Math.sin(t * p.f * 1.1 + p.ph)) ** 2
      const R = 12 * p.size * dpr
      g.globalAlpha = blink
      g.drawImage(sprite, x - R, y - R, R * 2, R * 2)
    }
    g.globalAlpha = 1
  },

  // Glowing embers rising on the heat.
  'fx-embers'(g, w, h, t, signal, env) {
    const dpr = env.dpr * sizeOf(w, env)
    const st = env.state
    if (!st.embers) {
      const rnd = seeded(37)
      st.embers = Array.from({ length: 70 }, () => ({ x: rnd(), sp: 0.08 + rnd() * 0.14, ph: rnd(), wob: rnd() * TAU, size: 0.6 + rnd() * 1.1 }))
    }
    const glow = g.createLinearGradient(0, h, 0, h * 0.5)
    glow.addColorStop(0, rgba(mix(WARM, env.accent, 0.2), 0.28))
    glow.addColorStop(1, rgba(WARM, 0))
    g.fillStyle = glow
    g.fillRect(0, 0, w, h)
    g.globalCompositeOperation = 'lighter'
    for (const e of st.embers) {
      const life = (((t * e.sp + e.ph) % 1) + 1) % 1
      const x = (e.x + Math.sin(t * 0.8 + e.wob) * 0.015 + life * 0.03) * w
      const y = h * (1.05 - life * 1.15)
      const heat = 1 - life
      const col = mix([255, 80, 30], [255, 220, 140], heat)
      const R = (2 + 5 * e.size) * dpr
      g.globalAlpha = heat * (0.6 + 0.4 * Math.sin(t * 9 + e.wob))
      g.drawImage(glowSprite(env, col), x - R, y - R, R * 2, R * 2)
    }
    g.globalAlpha = 1
  },

  // Fine glitter catching a slow sweep of light.
  'fx-glitter'(g, w, h, t, signal, env) {
    const dpr = env.dpr * sizeOf(w, env)
    const st = env.state
    const count = Math.round(Math.min(700, (w * h) / (900 * env.dpr * env.dpr)))
    if (!st.flecks || st.flecks.length !== count) {
      const rnd = seeded(43)
      st.flecks = Array.from({ length: count }, () => ({ x: rnd(), y: rnd(), f: 1 + rnd() * 3, ph: rnd() * TAU, tint: rnd() }))
    }
    const sweep = ((t * 0.12) % 1.6) - 0.3
    g.globalCompositeOperation = 'lighter'
    for (const s of st.flecks) {
      const near = Math.max(0, 1 - Math.abs(s.x * 0.8 + s.y * 0.2 - sweep) * 5)
      const spark = Math.max(0, Math.sin(t * s.f + s.ph)) ** 10
      const a = Math.min(1, 0.28 + spark * 0.75 + near * 0.6)
      const x = s.x * w
      const y = s.y * h
      const col = s.tint < 0.5 ? WHITE : s.tint < 0.8 ? mix(env.accent, WHITE, 0.5) : mix(env.cyan, WHITE, 0.5)
      g.fillStyle = rgba(col, a)
      g.fillRect(x - dpr * 0.7, y - dpr * 0.7, dpr * 1.4, dpr * 1.4)
      if (a > 0.8) {
        const arm = (3 + 5 * a) * dpr
        g.strokeStyle = rgba(col, a * 0.7)
        g.lineWidth = 0.7 * dpr
        g.beginPath()
        g.moveTo(x - arm, y)
        g.lineTo(x + arm, y)
        g.moveTo(x, y - arm)
        g.lineTo(x, y + arm)
        g.stroke()
      }
    }
  },

  // Rain on glass: beads that sit, and drops that run down leaving a trail.
  'fx-rain'(g, w, h, t, signal, env) {
    const dpr = env.dpr * sizeOf(w, env)
    const st = env.state
    if (!st.beads) {
      const rnd = seeded(47)
      st.beads = Array.from({ length: 140 }, () => ({ x: rnd(), y: rnd(), r: 0.6 + rnd() * 1.8 }))
      st.runners = Array.from({ length: 9 }, () => ({ x: rnd(), sp: 0.05 + rnd() * 0.08, ph: rnd(), r: 1.6 + rnd() * 1.4 }))
    }
    g.strokeStyle = 'rgba(200,220,255,.08)'
    g.lineWidth = dpr
    for (let i = 0; i < 40; i++) {
      const x = (((i * 733) % 1000) / 1000) * w
      const y = ((((i * 419) % 1000) / 1000 + t * 0.9) % 1) * h * 1.3 - h * 0.2
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x - 2 * dpr, y + 18 * dpr)
      g.stroke()
    }
    const drop = (x, y, r) => {
      g.fillStyle = 'rgba(10,14,24,.35)'
      g.beginPath()
      g.arc(x, y + r * 0.2, r, 0, TAU)
      g.fill()
      g.fillStyle = 'rgba(220,235,255,.55)'
      g.beginPath()
      g.arc(x - r * 0.25, y - r * 0.3, r * 0.4, 0, TAU)
      g.fill()
      g.strokeStyle = 'rgba(220,235,255,.25)'
      g.lineWidth = 0.6 * dpr
      g.beginPath()
      g.arc(x, y, r, 0, TAU)
      g.stroke()
    }
    for (const b of st.beads) drop(b.x * w, b.y * h, b.r * dpr * 1.4)
    for (const r of st.runners) {
      const life = (((t * r.sp + r.ph) % 1) + 1) % 1
      const y = life * h * 1.2 - h * 0.1
      const x = r.x * w + Math.sin(life * 18) * 2 * dpr
      g.strokeStyle = 'rgba(200,220,255,.12)'
      g.lineWidth = r.r * dpr
      g.beginPath()
      g.moveTo(x, Math.max(0, y - h * 0.35))
      g.lineTo(x, y)
      g.stroke()
      drop(x, y, r.r * dpr * 1.8)
    }
  },

  // Soft depth-of-field snow: blurry near flakes, sharp far ones.
  'fx-snow'(g, w, h, t, signal, env) {
    const dpr = env.dpr * sizeOf(w, env)
    const st = env.state
    if (!st.flakes) {
      const rnd = seeded(53)
      st.flakes = Array.from({ length: 120 }, () => ({ x: rnd(), ph: rnd(), d: rnd(), sw: rnd() * TAU }))
    }
    const soft = glowSprite(env, [235, 242, 255])
    g.globalCompositeOperation = 'lighter'
    for (const f of st.flakes) {
      const depth = f.d < 0.55 ? 0 : f.d < 0.88 ? 1 : 2
      const speed = [0.05, 0.09, 0.16][depth]
      const y = (((t * speed + f.ph) % 1.1) - 0.05) * h
      const x = (f.x + Math.sin(t * 0.6 + f.sw) * 0.01 * (depth + 1)) * w
      if (depth === 2) {
        const R = 14 * dpr
        g.globalAlpha = 0.35
        g.drawImage(soft, x - R, y - R, R * 2, R * 2)
      } else {
        const r = (depth ? 1.6 : 0.9) * dpr
        g.globalAlpha = depth ? 0.8 : 0.5
        g.fillStyle = '#fff'
        g.beginPath()
        g.arc(x, y, r, 0, TAU)
        g.fill()
      }
    }
    g.globalAlpha = 1
  },

  // Underwater light caustics: an interference pattern drawn small and scaled up.
  'fx-caustics'(g, w, h, t, signal, env) {
    const bw = Math.max(16, Math.round(w / 10))
    const bh = Math.max(8, Math.round(h / 10))
    const buf = buffer(env, 'caustic', bw, bh)
    const c = buf.getContext('2d')
    const img = (env.state.img && env.state.img.width === bw && env.state.img.height === bh) ? env.state.img : (env.state.img = c.createImageData(bw, bh))
    const data = img.data
    const tint = mix(env.cyan, env.accent, 0.25)
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const u = (x / bw) * 9
        const v = (y / bh) * 9 * (bh / bw) * 4
        let s = Math.sin(u * 1.3 + t * 0.9) + Math.sin(v * 1.7 - t * 0.7) + Math.sin((u + v) * 0.9 + t * 1.1) + Math.sin(Math.hypot(u - 4.5, v - 2) * 1.6 - t * 1.3)
        s = Math.abs(s) / 4
        const light = Math.pow(1 - s, 8)
        const i = (y * bw + x) * 4
        data[i] = tint[0] + (255 - tint[0]) * light
        data[i + 1] = tint[1] + (255 - tint[1]) * light
        data[i + 2] = tint[2] + (255 - tint[2]) * light
        data[i + 3] = 255 * Math.min(1, light * 1.4)
      }
    }
    c.putImageData(img, 0, 0)
    g.globalCompositeOperation = 'lighter'
    g.imageSmoothingEnabled = true
    g.globalAlpha = 0.42
    g.drawImage(buf, 0, 0, w, h)
    g.globalAlpha = 1
  },

  // Slow lava-lamp blobs in the accent colours (metaballs, drawn small and scaled up).
  'fx-lava'(g, w, h, t, signal, env) {
    const bw = Math.max(24, Math.round(w / 6))
    const bh = Math.max(8, Math.round(h / 6))
    const buf = buffer(env, 'lava', bw, bh)
    const c = buf.getContext('2d')
    const img = (env.state.img && env.state.img.width === bw && env.state.img.height === bh) ? env.state.img : (env.state.img = c.createImageData(bw, bh))
    const data = img.data
    const palette = [env.accent, env.pink, [255, 140, 80], env.cyan]
    const blobs = Array.from({ length: 7 }, (_, i) => ({
      x: bw * (0.1 + 0.8 * (0.5 + 0.5 * Math.sin(t * (0.07 + i * 0.013) + i * 1.7))),
      y: bh * (0.5 + 0.55 * Math.sin(t * (0.11 + i * 0.017) + i * 2.3)),
      r: bh * (0.22 + (i % 3) * 0.07),
      col: palette[i % palette.length],
    }))
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        let field = 0
        let r = 0
        let gg = 0
        let b = 0
        for (const blob of blobs) {
          const dx = x - blob.x
          const dy = (y - blob.y) * 1.4
          const f = (blob.r * blob.r) / (dx * dx + dy * dy + 0.5)
          field += f
          r += blob.col[0] * f
          gg += blob.col[1] * f
          b += blob.col[2] * f
        }
        const i = (y * bw + x) * 4
        const alpha = Math.min(1, Math.max(0, (field - 1) * 5))
        data[i] = r / field
        data[i + 1] = gg / field
        data[i + 2] = b / field
        data[i + 3] = alpha * 175
      }
    }
    c.putImageData(img, 0, 0)
    g.imageSmoothingEnabled = true
    g.globalCompositeOperation = 'lighter'
    g.drawImage(buf, 0, 0, w, h)
  },

  // An exploding star: a bright core, turning rays and shockwaves on the beat. Owner only.
  'fx-supernova'(g, w, h, t, signal, env) {
    const dpr = env.dpr * sizeOf(w, env)
    const st = env.state
    const cx = w * 0.5
    const cy = h * 0.5
    st.waves ??= []
    st.next ??= t + 0.3
    if (beat(env, signal, 0.6) || t > st.next) {
      st.waves.push({ at: t, power: 0.6 + signal.kick * 0.6 })
      st.next = t + 2.6
    }
    st.waves = st.waves.filter((wave) => t - wave.at < 2.4)
    g.globalCompositeOperation = 'lighter'
    // rays
    const rays = 18
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * TAU + t * 0.05 * (i % 2 ? 1 : -1)
      const len = h * (0.5 + 0.35 * Math.sin(t * 0.7 + i * 1.9)) * (1 + signal.level * 0.6)
      const grad = g.createLinearGradient(cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len)
      grad.addColorStop(0, rgba(mix(GOLD, WHITE, 0.5), 0.35))
      grad.addColorStop(1, rgba(env.accent, 0))
      g.strokeStyle = grad
      g.lineWidth = (2 + (i % 3)) * dpr
      g.beginPath()
      g.moveTo(cx, cy)
      g.lineTo(cx + Math.cos(a) * len * 1.8, cy + Math.sin(a) * len)
      g.stroke()
    }
    // shockwaves
    for (const wave of st.waves) {
      const age = (t - wave.at) / 2.4
      const R = h * (0.1 + age * 1.6)
      const fade = (1 - age) ** 2 * wave.power
      for (const [lw, a, col] of [[10, 0.12, env.accent], [3, 0.5, env.pink], [1.2, 0.9, mix(GOLD, WHITE, 0.5)]]) {
        g.strokeStyle = rgba(col, a * fade)
        g.lineWidth = lw * dpr
        g.beginPath()
        g.ellipse(cx, cy, R * 1.9, R, 0, 0, TAU)
        g.stroke()
      }
    }
    // core
    const pulse = 1 + 0.12 * Math.sin(t * 3) + signal.kick * 0.5
    const core = h * 0.32 * pulse
    g.drawImage(glowSprite(env, mix(GOLD, WHITE, 0.3)), cx - core, cy - core, core * 2, core * 2)
    g.drawImage(glowSprite(env, env.accent), cx - core * 2, cy - core * 2, core * 4, core * 4)
  },

  // Border: live EQ bars hanging from the top edge and rising from the bottom edge.
  'border-spectrum'(g, w, h, t, signal, env) {
    const dpr = env.dpr * sizeOf(w, env)
    const N = Math.max(24, Math.round(w / (7 * dpr)))
    const step = w / N
    const bw = Math.max(dpr, step * 0.55)
    g.globalCompositeOperation = 'lighter'
    for (let i = 0; i < N; i++) {
      const u = i / N
      const v = bin(signal, Math.floor(u * 56), t)
      const vb = bin(signal, Math.floor((1 - u) * 56), t)
      const col = u < 0.5 ? mix(env.accent, env.cyan, u * 2) : mix(env.cyan, env.pink, (u - 0.5) * 2)
      const x = i * step + (step - bw) / 2
      g.fillStyle = rgba(col, 0.55 + v * 0.45)
      g.fillRect(x, 0, bw, (3 + v * 22) * dpr)
      g.fillStyle = rgba(col, 0.55 + vb * 0.45)
      const hb = (3 + vb * 22) * dpr
      g.fillRect(x, h - hb, bw, hb)
    }
  },

  // Border: an oscilloscope line along the bottom edge and a faint rule round the rest.
  'border-waveform'(g, w, h, t, signal, env) {
    const dpr = env.dpr * sizeOf(w, env)
    g.strokeStyle = rgba(env.accent, 0.35)
    g.lineWidth = dpr
    g.strokeRect(dpr * 0.5, dpr * 0.5, w - dpr, h - dpr)
    const base = h - 14 * dpr
    const P = Math.max(80, Math.round(w / (4 * dpr)))
    const points = []
    for (let i = 0; i <= P; i++) {
      const u = i / P
      const band = bin(signal, Math.floor(u * 50), t)
      const swing = Math.sin(u * TAU * 14 + t * 4) * 0.6 + Math.sin(u * TAU * 37 - t * 6.3) * 0.4
      points.push([u * w, base + swing * band * 22 * dpr])
    }
    const line = g.createLinearGradient(0, 0, w, 0)
    line.addColorStop(0, rgba(env.accent, 0))
    line.addColorStop(0.15, rgba(env.accent, 1))
    line.addColorStop(0.5, rgba(mix(env.cyan, WHITE, 0.3), 1))
    line.addColorStop(0.85, rgba(env.pink, 1))
    line.addColorStop(1, rgba(env.pink, 0))
    g.globalCompositeOperation = 'lighter'
    g.strokeStyle = line
    g.lineJoin = 'round'
    for (const [lw, a] of [[8, 0.1], [3, 0.3], [1.3, 1]]) {
      g.globalAlpha = a
      g.lineWidth = lw * dpr
      g.beginPath()
      points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.stroke()
    }
    g.globalAlpha = 1
  },

  // Border: circuit traces along the edges with pulses running inward, more on the beat.
  'border-circuit'(g, w, h, t, signal, env) {
    const dpr = env.dpr * sizeOf(w, env)
    const st = env.state
    if (!st.traces || st.w !== w || st.h !== h) {
      const rnd = seeded(61)
      st.w = w
      st.h = h
      st.traces = []
      const unit = 7 * dpr
      const band = Math.min(h * 0.2, 54 * dpr)
      // In from the edge, a 45 degree bend, then a run along the edge; the depth stays inside `band`.
      const add = (x, y, dx, dy) => {
        const along = rnd() < 0.5 ? -1 : 1
        const ax = dy !== 0 ? along : 0
        const ay = dx !== 0 ? along : 0
        const inward = band * (0.25 + rnd() * 0.35)
        const diagonal = band * (0.15 + rnd() * 0.25)
        const run = unit * (2 + Math.floor(rnd() * 6))
        const p1 = [x + dx * inward, y + dy * inward]
        const p2 = [p1[0] + (ax + dx) * diagonal, p1[1] + (ay + dy) * diagonal]
        const p3 = [p2[0] + ax * run, p2[1] + ay * run]
        st.traces.push(rnd() < 0.3 ? [[x, y], p1] : [[x, y], p1, p2, p3])
      }
      const gapX = 40 * dpr
      const gapY = 30 * dpr
      for (let x = gapX * 0.6; x < w - gapX * 0.4; x += gapX * (0.6 + rnd() * 0.8)) {
        add(x, 0, 0, 1)
        add(x + gapX * 0.3, h, 0, -1)
      }
      for (let y = gapY * 0.8; y < h - gapY * 0.5; y += gapY * (0.7 + rnd() * 0.7)) {
        add(0, y, 1, 0)
        add(w, y + gapY * 0.2, -1, 0)
      }
      st.pulses = []
    }
    g.lineCap = 'round'
    g.lineJoin = 'round'
    g.strokeStyle = rgba(mix(env.accent, env.cyan, 0.3), 0.35)
    g.lineWidth = 1.2 * dpr
    g.beginPath()
    for (const pts of st.traces) pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.stroke()
    g.fillStyle = rgba(mix(env.accent, env.cyan, 0.3), 0.6)
    for (const pts of st.traces) {
      const [x, y] = pts[pts.length - 1]
      g.beginPath()
      g.arc(x, y, 2.2 * dpr, 0, TAU)
      g.fill()
    }
    const rnd = (st.rnd ??= seeded(67))
    const spawn = 0.02 + signal.level * 0.06
    if (beat(env, signal)) for (let i = 0; i < 10; i++) st.pulses.push({ trace: Math.floor(rnd() * st.traces.length), at: t })
    if (rnd() < spawn) st.pulses.push({ trace: Math.floor(rnd() * st.traces.length), at: t })
    st.pulses = st.pulses.filter((p) => t - p.at < 1.2)
    g.globalCompositeOperation = 'lighter'
    for (const p of st.pulses) {
      const pts = st.traces[p.trace]
      const f = (t - p.at) / 1.2
      const seg = Math.min(pts.length - 2, Math.floor(f * (pts.length - 1)))
      const local = f * (pts.length - 1) - seg
      const [ax, ay] = pts[seg]
      const [bx, by] = pts[seg + 1]
      const x = ax + (bx - ax) * local
      const y = ay + (by - ay) * local
      const R = 7 * dpr
      g.globalAlpha = 1 - f * 0.6
      g.drawImage(glowSprite(env, mix(env.cyan, WHITE, 0.3)), x - R, y - R, R * 2, R * 2)
    }
    g.globalAlpha = 1
  },
}
