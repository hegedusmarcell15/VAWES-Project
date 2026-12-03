// Canvas draws for avatar frames (canvas box 1.75em) and auras (canvas box 1.9em).
import { TAU, WHITE, bin, fadingLine, glowSprite, mix, rgba, seeded } from './util.js'
import { outline } from '../shapes.js'

const FRAME_BOX = 1.75
const AURA_BOX = 1.9

// One heartbeat: P wave, the QRS spike and the T wave, for u in 0..1.
const bump = (u, centre, width) => Math.exp(-(((u - centre) / width) ** 2))
const ecg = (u) => 0.12 * bump(u, 0.14, 0.025) - 0.12 * bump(u, 0.235, 0.008) + bump(u, 0.265, 0.01)
  - 0.35 * bump(u, 0.295, 0.01) + 0.25 * bump(u, 0.52, 0.045)

export const AVATAR = {
  // Live mirrored spectrum ring, bass on top. Ported from the approved look test.
  'frame-pulse'(g, w, h, t, signal, env) {
    const D = w / FRAME_BOX
    const cx = w / 2
    const cy = h / 2
    const big = D > 70
    const N = big ? 84 : 44
    const r0 = D * 0.5 + Math.max(1.5, D * 0.012)
    const lw = Math.max(1.4, D * (big ? 0.014 : 0.03))
    g.lineCap = 'round'
    g.beginPath()
    g.arc(cx, cy, r0 - lw * 0.2, 0, TAU)
    g.strokeStyle = rgba(env.accent, 0.55)
    g.lineWidth = Math.max(1, D * 0.008)
    g.stroke()
    for (let pass = 0; pass < (big ? 2 : 1); pass++) {
      g.globalCompositeOperation = pass ? 'lighter' : 'source-over'
      for (let i = 0; i < N; i++) {
        const k = i <= N / 2 ? i : N - i
        const f = k / (N / 2)
        const v = bin(signal, Math.floor(f * 46), t)
        const len = D * (0.018 + 0.2 * v)
        const a = -Math.PI / 2 + (i / N) * TAU
        const col = f < 0.5 ? mix(env.accent, env.cyan, f * 2) : mix(env.cyan, env.pink, (f - 0.5) * 2)
        g.strokeStyle = rgba(col, pass ? 0.16 * v : 0.55 + 0.45 * v)
        g.lineWidth = pass ? lw * 3.2 : lw
        g.beginPath()
        g.moveTo(cx + Math.cos(a) * (r0 + lw), cy + Math.sin(a) * (r0 + lw))
        g.lineTo(cx + Math.cos(a) * (r0 + lw + len), cy + Math.sin(a) * (r0 + lw + len))
        g.stroke()
      }
    }
  },

  // Aurora colours flowing along the rim with soft curtains of light outward; they grow with the
  // music. The curtains are drawn small and scaled up, which softens them like a real aurora.
  'frame-aurora'(g, w, h, t, signal, env) {
    const D = w / FRAME_BOX
    const cx = w / 2
    const cy = h / 2
    const big = D > 70
    const st = env.state
    const bw = Math.max(8, Math.round(w / (big ? 3 : 2)))
    const bh = Math.max(8, Math.round(h / (big ? 3 : 2)))
    if (!st.buf || st.buf.width !== bw || st.buf.height !== bh) {
      st.buf = document.createElement('canvas')
      st.buf.width = bw
      st.buf.height = bh
    }
    const b = st.buf.getContext('2d')
    const k = bw / w
    const bx = cx * k
    const by = cy * k
    const r0 = (D * 0.5 + Math.max(1, D * 0.008)) * k
    const N = big ? 120 : 72
    const energy = 0.8 + signal.level * 0.7
    const cols = [env.green, env.accent, env.pink, env.cyan]
    b.setTransform(1, 0, 0, 1, 0, 0)
    b.globalCompositeOperation = 'source-over'
    b.clearRect(0, 0, bw, bh)
    b.globalCompositeOperation = 'lighter'
    for (let i = 0; i < N; i++) {
      const u = i / N
      const a0 = -Math.PI / 2 + u * TAU
      const a1 = a0 + (TAU / N) * 1.1
      const flow = ((((u + t * 0.035) % 1) + 1) % 1) * cols.length
      const c0 = Math.floor(flow)
      const col = mix(cols[c0], cols[(c0 + 1) % cols.length], flow - c0)
      const fold = 0.5 + 0.5 * Math.sin(u * TAU * 5 + t * 0.9) * Math.sin(u * TAU * 2 - t * 0.4)
      const streak = 0.6 + 0.4 * Math.sin(u * TAU * 23 + t * 1.3)
      const m = i <= N / 2 ? i : N - i
      const band = bin(signal, Math.floor((m / (N / 2)) * 40), t)
      const len = D * k * (0.07 + 0.17 * fold) * (1 + band * 0.8 * energy)
      b.fillStyle = rgba(col, (0.25 + 0.75 * fold) * streak * energy * 0.6)
      b.beginPath()
      b.moveTo(bx + Math.cos(a0) * r0, by + Math.sin(a0) * r0)
      b.lineTo(bx + Math.cos(a1) * r0, by + Math.sin(a1) * r0)
      b.lineTo(bx + Math.cos(a1) * (r0 + len), by + Math.sin(a1) * (r0 + len))
      b.lineTo(bx + Math.cos(a0) * (r0 + len), by + Math.sin(a0) * (r0 + len))
      b.closePath()
      b.fill()
    }
    b.globalCompositeOperation = 'destination-in'
    const fade = b.createRadialGradient(bx, by, r0, bx, by, r0 + D * k * 0.3)
    fade.addColorStop(0, 'rgba(0,0,0,1)')
    fade.addColorStop(0.35, 'rgba(0,0,0,.6)')
    fade.addColorStop(1, 'rgba(0,0,0,0)')
    b.fillStyle = fade
    b.fillRect(0, 0, bw, bh)
    g.globalCompositeOperation = 'lighter'
    g.imageSmoothingEnabled = true
    g.drawImage(st.buf, 0, 0, w, h)
    // the rim itself: one continuous ring in the same flowing colours
    const rimR = D * 0.5 + Math.max(1, D * 0.008)
    let rim = rgba(mix(env.accent, WHITE, 0.35), 1)
    if (g.createConicGradient) {
      rim = g.createConicGradient(-Math.PI / 2 - t * 0.035 * TAU, cx, cy)
      cols.forEach((col, i) => rim.addColorStop(i / cols.length, rgba(mix(col, WHITE, 0.35), 1)))
      rim.addColorStop(1, rgba(mix(cols[0], WHITE, 0.35), 1))
    }
    g.strokeStyle = rim
    for (const [width, alpha] of [[D * 0.035, 0.3], [Math.max(1, D * 0.011), 1]]) {
      g.globalAlpha = alpha
      g.lineWidth = width
      g.beginPath()
      g.arc(cx, cy, rimR, 0, TAU)
      g.stroke()
    }
    g.globalAlpha = 1
  },

  // Electric arcs crawling along the rim of whatever shape the avatar has; more of them on the beat.
  'frame-plasma'(g, w, h, t, signal, env) {
    const D = w / FRAME_BOX
    const big = D > 70
    const edge = outline(env.shape, big ? 200 : 120)
    const n = edge.length
    const offset = (w - D) / 2
    const inset = 0.965
    const at = (i) => {
      const [x, y] = edge[((i % n) + n) % n]
      return [offset + (50 + (x - 50) * inset) * (D / 100), offset + (50 + (y - 50) * inset) * (D / 100)]
    }
    g.globalCompositeOperation = 'lighter'
    g.lineJoin = 'round'
    g.lineCap = 'round'
    // a faint live rim under the arcs
    g.beginPath()
    for (let i = 0; i <= n; i++) {
      const [x, y] = at(i)
      if (i) g.lineTo(x, y)
      else g.moveTo(x, y)
    }
    g.strokeStyle = rgba(mix(env.accent, env.cyan, 0.4), 0.35 + signal.level * 0.3)
    g.lineWidth = Math.max(1, D * 0.008)
    g.stroke()
    // arcs re-strike about 14 times a second
    const strike = Math.floor(t * 14)
    const count = (big ? 4 : 3) + Math.round(signal.kick * 3)
    const amp = D * (0.018 + signal.level * 0.012 + signal.kick * 0.02)
    for (let a = 0; a < count; a++) {
      const rnd = seeded(strike * 31 + a * 977)
      const centre = Math.floor((((a * 0.37 + t * (0.05 + a * 0.013) * (a % 2 ? -1 : 1)) % 1) + 1) % 1 * n)
      const half = Math.floor(n * (0.04 + rnd() * 0.05))
      const points = []
      for (let i = -half; i <= half; i++) {
        const [x, y] = at(centre + i)
        const [px, py] = at(centre + i - 1)
        const [nx, ny] = at(centre + i + 1)
        const tx = nx - px
        const ty = ny - py
        const len = Math.hypot(tx, ty) || 1
        const taper = Math.sin(((i + half) / (2 * half)) * Math.PI)
        const jitter = (rnd() - 0.5) * 2 * amp * taper
        points.push([x - (ty / len) * jitter, y + (tx / len) * jitter])
      }
      const col = a % 2 ? env.cyan : mix(env.accent, WHITE, 0.2)
      for (const [width, alpha, c] of [[5, 0.18, col], [2, 0.5, col], [0.9, 1, WHITE]]) {
        g.beginPath()
        points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
        g.strokeStyle = rgba(c, alpha)
        g.lineWidth = width * env.dpr * (big ? 1 : 0.7)
        g.stroke()
      }
    }
  },

  // An ECG trace sweeping round the ring; its spikes grow with the music and jump on the beat.
  'frame-heartbeat'(g, w, h, t, signal, env) {
    const D = w / FRAME_BOX
    const cx = w / 2
    const cy = h / 2
    const big = D > 70
    const r0 = D * 0.5 + Math.max(1.5, D * 0.04)
    const amp = D * (0.11 + 0.05 * signal.level + 0.09 * signal.kick)
    g.beginPath()
    g.arc(cx, cy, r0, 0, TAU)
    g.strokeStyle = rgba(env.accent, 0.3)
    g.lineWidth = Math.max(1, D * 0.007)
    g.stroke()
    const head = (t * 1.25) % TAU
    const trail = TAU * 0.8
    const P = big ? 220 : 110
    const points = []
    for (let j = 0; j <= P; j++) {
      const angle = head - trail * (1 - j / P)
      const u = ((((angle / TAU) * 4) % 1) + 1) % 1
      const r = r0 + amp * ecg(u)
      points.push([cx + Math.cos(angle - Math.PI / 2) * r, cy + Math.sin(angle - Math.PI / 2) * r])
    }
    g.lineJoin = 'round'
    g.lineCap = 'round'
    g.globalCompositeOperation = 'lighter'
    const passes = big ? [[7, 0.16], [3, 0.5], [1.5, 1]] : [[3.5, 0.22], [1.5, 1]]
    for (const [width, alpha] of passes) {
      g.lineWidth = width * env.dpr
      g.strokeStyle = rgba(mix(env.accent, WHITE, width < 2 ? 0.55 : 0.15), 1)
      fadingLine(g, points, (f) => alpha * f ** 1.3, big ? 14 : 8)
    }
    const [hx, hy] = points[P]
    const R = D * (big ? 0.07 : 0.11)
    g.drawImage(glowSprite(env, mix(env.accent, WHITE, 0.3)), hx - R, hy - R, R * 2, R * 2)
  },

  // A circular oscilloscope: two traces whose swing follows the music.
  'frame-waveform'(g, w, h, t, signal, env) {
    const D = w / FRAME_BOX
    const cx = w / 2
    const cy = h / 2
    const big = D > 70
    const r0 = D * 0.5 + Math.max(1.5, D * 0.045)
    const P = big ? 180 : 96
    const trace = (phase, gain) => {
      const pts = []
      for (let j = 0; j <= P; j++) {
        const a = (j / P) * TAU
        const k = j <= P / 2 ? j : P - j
        const band = bin(signal, Math.floor((k / (P / 2)) * 44), t)
        const swing = Math.sin(a * 18 + t * 2.6 + phase) * 0.65 + Math.sin(a * 7 - t * 1.7 + phase * 2) * 0.35
        const r = r0 + D * (0.012 + 0.095 * band * gain) * swing
        pts.push([cx + Math.sin(a) * r, cy - Math.cos(a) * r])
      }
      return pts
    }
    g.globalCompositeOperation = 'lighter'
    g.lineJoin = 'round'
    for (const [phase, gain, col] of [[0, 1, env.accent], [1.9, 0.75, env.cyan]]) {
      const pts = trace(phase, gain)
      for (const [width, alpha] of big ? [[6, 0.08], [2.4, 0.3], [1.1, 0.95]] : [[3, 0.15], [1.2, 0.95]]) {
        g.beginPath()
        g.moveTo(pts[0][0], pts[0][1])
        for (const [x, y] of pts) g.lineTo(x, y)
        g.closePath()
        g.lineWidth = width * env.dpr
        g.strokeStyle = rgba(mix(col, WHITE, width < 2 ? 0.35 : 0), alpha)
        g.stroke()
      }
    }
  },

  // Warm lights drifting around the avatar, blinking slowly.
  'aura-fireflies'(g, w, h, t, signal, env) {
    const D = w / AURA_BOX
    const cx = w / 2
    const cy = h / 2
    const big = D > 70
    const st = env.state
    if (!st.flies || st.big !== big) {
      const rnd = seeded(7)
      st.big = big
      st.flies = Array.from({ length: big ? 22 : 12 }, () => ({
        a: rnd() * TAU, r: 0.56 + rnd() * 0.36, sp: (0.05 + rnd() * 0.08) * (rnd() < 0.5 ? -1 : 1),
        wob: rnd() * TAU, f: 0.6 + rnd() * 0.9, ph: rnd() * TAU, size: 0.6 + rnd() * 0.7,
      }))
    }
    const warm = mix([255, 210, 120], env.accent, 0.2)
    const sprite = glowSprite(env, warm)
    g.globalCompositeOperation = 'lighter'
    for (const p of st.flies) {
      const a = p.a + t * p.sp
      const rr = D * (p.r + 0.035 * Math.sin(t * p.f + p.wob))
      const x = cx + Math.cos(a) * rr + Math.sin(t * 0.7 * p.f + p.ph) * D * 0.03
      const y = cy + Math.sin(a) * rr * 0.92 + Math.cos(t * 0.5 * p.f + p.ph) * D * 0.04
      const blink = 0.15 + 0.85 * Math.max(0, Math.sin(t * p.f * 1.2 + p.ph)) ** 2
      const R = D * 0.05 * p.size
      g.globalAlpha = blink
      g.drawImage(sprite, x - R, y - R, R * 2, R * 2)
      g.fillStyle = 'rgba(255,248,224,1)'
      g.beginPath()
      g.arc(x, y, Math.max(0.7 * env.dpr, D * 0.006 * p.size), 0, TAU)
      g.fill()
    }
    g.globalAlpha = 1
  },

  // Glittering dust motes on slow orbits; the inner ones move faster.
  'aura-dust'(g, w, h, t, signal, env) {
    const D = w / AURA_BOX
    const cx = w / 2
    const cy = h / 2
    const big = D > 70
    const st = env.state
    if (!st.motes || st.big !== big) {
      const rnd = seeded(19)
      st.big = big
      st.motes = Array.from({ length: big ? 80 : 36 }, () => {
        const r = 0.53 + rnd() ** 1.4 * 0.4
        return {
          a: rnd() * TAU, r, sp: 0.09 / r ** 1.5, tw: 1 + rnd() * 3, ph: rnd() * TAU,
          bright: rnd() < 0.12, tint: rnd(),
        }
      })
    }
    g.globalCompositeOperation = 'lighter'
    for (const m of st.motes) {
      const a = m.a + t * m.sp
      const x = cx + Math.cos(a) * D * m.r
      const y = cy + Math.sin(a) * D * m.r * 0.86
      const twinkle = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * m.tw + m.ph)) ** 3
      const col = m.tint < 0.45 ? WHITE : m.tint < 0.75 ? mix(env.accent, WHITE, 0.45) : mix(env.cyan, WHITE, 0.4)
      const size = Math.max(0.8 * env.dpr, D * 0.007)
      g.fillStyle = rgba(col, twinkle)
      g.fillRect(x - size / 2, y - size / 2, size, size)
      if (m.bright && twinkle > 0.5) {
        const arm = D * 0.035 * twinkle
        g.strokeStyle = rgba(col, twinkle * 0.8)
        g.lineWidth = Math.max(0.6, env.dpr * 0.7)
        g.beginPath()
        g.moveTo(x - arm, y)
        g.lineTo(x + arm, y)
        g.moveTo(x, y - arm)
        g.lineTo(x, y + arm)
        g.stroke()
      }
    }
  },

  // Light bars rising behind the avatar like a skyline, bass in the middle.
  'aura-soundstage'(g, w, h, t, signal, env) {
    const D = w / AURA_BOX
    const cx = w / 2
    const cy = h / 2
    const N = D > 70 ? 31 : 17
    const span = w * 0.94
    const step = span / N
    const base = cy + D * 0.32
    const top = base - D * 1.05
    const fill = g.createLinearGradient(0, base, 0, top)
    fill.addColorStop(0, rgba(env.accent, 0))
    fill.addColorStop(0.35, rgba(env.accent, 0.55))
    fill.addColorStop(0.8, rgba(mix(env.accent, env.cyan, 0.6), 0.85))
    fill.addColorStop(1, rgba(mix(env.cyan, WHITE, 0.4), 1))
    g.globalCompositeOperation = 'lighter'
    for (let i = 0; i < N; i++) {
      const u = N > 1 ? i / (N - 1) : 0.5
      const d = Math.abs(u - 0.5) * 2
      const band = bin(signal, Math.floor(2 + d * 36), t)
      // a skyline that peaks behind the head, so the middle bars rise above the avatar
      const height = Math.min(D * 1.18, D * (0.3 + 0.62 * (1 - d) ** 1.2 + 0.55 * band))
      const x = cx - span / 2 + i * step + step * 0.19
      const bw = step * 0.62
      g.fillStyle = fill
      g.fillRect(x, base - height, bw, height)
      g.fillStyle = rgba(mix(env.cyan, WHITE, 0.6), 0.9)
      g.fillRect(x, base - height - Math.max(1, D * 0.008), bw, Math.max(1, D * 0.008))
    }
  },

  // Fine streaks of light rain falling behind the avatar.
  'aura-rain'(g, w, h, t, signal, env) {
    const D = w / AURA_BOX
    const big = D > 70
    const st = env.state
    if (!st.drops || st.big !== big) {
      const rnd = seeded(23)
      st.big = big
      st.drops = Array.from({ length: big ? 48 : 24 }, () => ({
        x: rnd(), sp: 0.28 + rnd() * 0.3, len: 0.05 + rnd() * 0.1, ph: rnd(), a: 0.25 + rnd() * 0.45, tint: rnd(),
      }))
    }
    g.globalCompositeOperation = 'lighter'
    g.lineCap = 'round'
    g.lineWidth = Math.max(0.8, D * 0.005)
    for (const d of st.drops) {
      const y = ((((t * d.sp + d.ph) % 1.3) + 1.3) % 1.3 - 0.15) * h
      const x = d.x * w + (y / h) * w * 0.04
      const len = d.len * D
      const col = d.tint < 0.5 ? WHITE : d.tint < 0.8 ? mix(env.cyan, WHITE, 0.3) : mix(env.accent, WHITE, 0.3)
      const grad = g.createLinearGradient(x, y - len, x, y)
      grad.addColorStop(0, rgba(col, 0))
      grad.addColorStop(1, rgba(col, d.a))
      g.strokeStyle = grad
      g.beginPath()
      g.moveTo(x - len * 0.04, y - len)
      g.lineTo(x, y)
      g.stroke()
    }
  },

  // Stars linked by thin lines, the whole figure drifting slowly round.
  'aura-constellation'(g, w, h, t, signal, env) {
    const D = w / AURA_BOX
    const cx = w / 2
    const cy = h / 2
    const big = D > 70
    const st = env.state
    if (!st.stars || st.big !== big) {
      const rnd = seeded(41)
      const count = big ? 17 : 11
      st.big = big
      st.stars = Array.from({ length: count }, (_, i) => ({
        a: (i / count) * TAU + rnd() * 0.35, r: 0.58 + rnd() * 0.33, tw: 0.8 + rnd() * 1.6, ph: rnd() * TAU, size: 0.6 + rnd() * 0.8,
      }))
      st.links = []
      st.stars.forEach((s, i) => {
        const next = (i + 1) % count
        if (rnd() < 0.8) st.links.push([i, next])
        if (rnd() < 0.25) st.links.push([i, (i + 2) % count])
      })
    }
    const spin = t * 0.025
    const pos = st.stars.map((s) => {
      const a = s.a + spin + 0.04 * Math.sin(t * 0.3 + s.ph)
      return [cx + Math.cos(a) * D * s.r, cy + Math.sin(a) * D * s.r * 0.9]
    })
    g.globalCompositeOperation = 'lighter'
    g.lineWidth = Math.max(0.7, D * 0.0045)
    g.strokeStyle = rgba(mix(env.accent, WHITE, 0.45), 0.32)
    g.beginPath()
    for (const [a, b] of st.links) {
      g.moveTo(pos[a][0], pos[a][1])
      g.lineTo(pos[b][0], pos[b][1])
    }
    g.stroke()
    const sprite = glowSprite(env, mix(env.accent, WHITE, 0.3))
    st.stars.forEach((s, i) => {
      const [x, y] = pos[i]
      const twinkle = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * s.tw + s.ph))
      const R = D * 0.045 * s.size
      g.globalAlpha = twinkle
      g.drawImage(sprite, x - R, y - R, R * 2, R * 2)
      g.fillStyle = '#fff'
      g.beginPath()
      g.arc(x, y, Math.max(0.8 * env.dpr, D * 0.008 * s.size), 0, TAU)
      g.fill()
    })
    g.globalAlpha = 1
  },
}
