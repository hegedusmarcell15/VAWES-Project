// Canvas draws for page backgrounds (page-*). They sit behind the profile text, so everything is
// faint; on light theme tones (env.light) they draw darker so they still read.
import { TAU, WHITE, bin, glowSprite, mix, rgba, seeded } from './util.js'

const INK = [24, 28, 44]

/** The colour a light-tone page needs: the same hue, pulled towards dark ink. */
const tone = (env, rgb) => (env.light ? mix(rgb, INK, 0.35) : rgb)

export const PAGE = {
  // A ribbon of sound-wave lines twisting across the top of the page; the song swells it.
  'page-waves'(g, w, h, t, signal, env) {
    const lines = 22
    const mid = h * 0.3
    const spread = h * 0.26
    const step = Math.max(6, Math.round(w / 180))
    const energy = 0.8 + signal.level * 1.2
    g.lineWidth = Math.max(1, env.dpr)
    g.lineJoin = 'round'
    for (let l = 0; l < lines; l++) {
      const k = l / (lines - 1)
      const amp = h * 0.09 * (0.6 + bin(signal, 3 + l, t) * 0.8) * energy
      const phase = t * 0.25 + k * 1.6
      g.strokeStyle = rgba(tone(env, mix(env.accent, env.cyan, k)), (env.light ? 0.3 : 0.24) * (0.35 + 0.65 * Math.sin(k * Math.PI)))
      g.beginPath()
      for (let x = 0; x <= w + step; x += step) {
        const u = x / w
        const swell = 0.6 + 0.4 * Math.sin(u * TAU * 0.5 + t * 0.1 + k)
        const y = mid + (k - 0.5) * spread + Math.sin(u * TAU * 1.1 + phase) * amp * swell + Math.sin(u * TAU * 2.7 - t * 0.35 + k * 2.2) * amp * 0.25
        if (x) g.lineTo(x, y)
        else g.moveTo(x, y)
      }
      g.stroke()
    }
  },

  // A faint giant spectrum across the top of the page, mirrored like a reflection.
  'page-equalizer'(g, w, h, t, signal, env) {
    const N = 48
    const slot = w / N
    const bw = slot * 0.62
    const base = h * 0.4
    const col = tone(env, env.accent)
    const top = rgba(tone(env, mix(env.accent, env.cyan, 0.5)), env.light ? 0.24 : 0.2)
    for (let i = 0; i < N; i++) {
      const v = bin(signal, Math.floor((i / N) * 48), t)
      const height = h * (0.04 + 0.36 * v)
      const x = i * slot + (slot - bw) / 2
      const up = g.createLinearGradient(0, base - height, 0, base)
      up.addColorStop(0, top)
      up.addColorStop(1, rgba(col, env.light ? 0.1 : 0.07))
      g.fillStyle = up
      g.fillRect(x, base - height, bw, height)
      const down = g.createLinearGradient(0, base, 0, base + height * 0.6)
      down.addColorStop(0, rgba(col, env.light ? 0.06 : 0.05))
      down.addColorStop(1, rgba(col, 0))
      g.fillStyle = down
      g.fillRect(x, base + 2 * env.dpr, bw, height * 0.6)
    }
  },

  // A quiet starfield that twinkles.
  'page-stars'(g, w, h, t, signal, env) {
    const dpr = env.dpr
    const st = env.state
    const count = Math.round(Math.min(520, (w * h) / (2600 * dpr * dpr)))
    if (!st.stars || st.stars.length !== count) {
      const rnd = seeded(71)
      st.stars = Array.from({ length: count }, () => ({ x: rnd(), y: rnd(), size: rnd(), tw: 0.4 + rnd() * 1.6, ph: rnd() * TAU, tint: rnd() }))
    }
    const glow = glowSprite(env, env.light ? tone(env, env.accent) : mix(env.cyan, WHITE, 0.5))
    for (const s of st.stars) {
      const twinkle = 0.5 + 0.5 * Math.sin(t * s.tw + s.ph)
      const x = s.x * w
      const y = s.y * h
      const r = (0.6 + s.size * 1.1) * dpr
      const col = env.light ? tone(env, s.tint < 0.7 ? env.accent : env.cyan) : s.tint < 0.75 ? WHITE : mix(env.accent, WHITE, 0.5)
      g.fillStyle = rgba(col, (env.light ? 0.18 : 0.25) + twinkle * (env.light ? 0.25 : 0.55) * s.size)
      g.fillRect(x - r / 2, y - r / 2, r, r)
      if (s.size > 0.93) {
        const R = 9 * dpr
        g.globalAlpha = (env.light ? 0.3 : 0.5) * twinkle
        g.drawImage(glow, x - R, y - R, R * 2, R * 2)
        g.globalAlpha = 1
      }
    }
  },

  // Slow floating points of light drifting upwards.
  'page-sparks'(g, w, h, t, signal, env) {
    const dpr = env.dpr
    const st = env.state
    if (!st.sparks) {
      const rnd = seeded(73)
      st.sparks = Array.from({ length: 46 }, () => ({ x: rnd(), y: rnd(), r: 2 + rnd() * 5, sp: 0.006 + rnd() * 0.012, sw: rnd() * TAU, tint: rnd(), a: 0.35 + rnd() * 0.4 }))
    }
    const palette = [env.accent, env.cyan, env.pink]
    for (const p of st.sparks) {
      const y = ((((p.y - t * p.sp) % 1) + 1) % 1) * h
      const x = (p.x + Math.sin(t * 0.3 + p.sw) * 0.015) * w
      const R = p.r * 3 * dpr
      const col = tone(env, mix(palette[Math.floor(p.tint * 3)], WHITE, env.light ? 0 : 0.3))
      g.globalAlpha = p.a * (0.7 + 0.3 * Math.sin(t * 0.8 + p.sw)) * (env.light ? 0.7 : 1)
      g.drawImage(glowSprite(env, col), x - R, y - R, R * 2, R * 2)
    }
    g.globalAlpha = 1
  },
}
