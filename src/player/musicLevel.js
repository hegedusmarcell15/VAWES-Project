// One shared "how loud is the music right now" signal for the profile effects.
//
// The audio engine hands us its AnalyserNode. While anything is subscribed, one
// requestAnimationFrame loop reads it and updates `signal`:
//   level - smoothed loudness, 0..1 (fast attack, slow release, auto-gain)
//   kick  - beat onset, 1 on a beat and decaying every frame
//   bins  - 64 log-spaced frequency bands, 0..1
//   live  - true while the analyser hears something
// CSS effects subscribe an element with watch(): the loop writes --lvl and --kick on that
// element only (never on :root, which would restyle the whole page). Canvas effects use
// onFrame() and read `signal` directly. The loop stops with no subscribers, while the tab
// is hidden, and for people who prefer reduced motion.

const BANDS = 64
const LOW_HZ = 35
const HIGH_HZ = 14000

export const signal = { level: 0, kick: 0, bins: new Float32Array(BANDS), live: false }

const raw = new Float32Array(BANDS)
const frameSubs = new Set()
const watched = new Set()
let getAnalyser = null
let freq = null
let raf = 0
let peak = 0.25
let prevLow = 0
let avgLow = 0

export function connectAnalyser(getter) {
  getAnalyser = typeof getter === 'function' ? getter : null
}

/** Fills `out` with 64 log-spaced bands (35 Hz to 14 kHz) from byte frequency data. Returns the low-band average. */
export function binsFrom(data, sampleRate, out) {
  const nyquist = sampleRate / 2
  const size = data.length
  for (let i = 0; i < BANDS; i += 1) {
    const f0 = LOW_HZ * Math.pow(HIGH_HZ / LOW_HZ, i / BANDS)
    const f1 = LOW_HZ * Math.pow(HIGH_HZ / LOW_HZ, (i + 1) / BANDS)
    const a = Math.min(size - 1, Math.floor((f0 / nyquist) * size))
    const b = Math.min(size, Math.max(a + 1, Math.ceil((f1 / nyquist) * size)))
    let sum = 0
    for (let k = a; k < b; k += 1) sum += data[k]
    // Higher bands carry less energy; tilt them up a little so the spectrum looks even.
    out[i] = Math.min(1, Math.pow(sum / (b - a) / 255, 1.5) * (1 + (i / BANDS) * 0.9))
  }
  let low = 0
  for (let i = 2; i < 14; i += 1) low += out[i]
  return low / 12
}

const motionAllowed = () => {
  if (typeof document !== 'undefined' && document.hidden) return false
  return !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

function read() {
  const analyser = getAnalyser?.()
  if (!analyser) return false
  if (!freq || freq.length !== analyser.frequencyBinCount) freq = new Uint8Array(analyser.frequencyBinCount)
  analyser.getByteFrequencyData(freq)
  binsFrom(freq, analyser.context.sampleRate, raw)
  let loudest = 0
  for (let i = 0; i < BANDS; i += 1) if (raw[i] > loudest) loudest = raw[i]
  return loudest > 0.02 ? loudest : false
}

function step(ms) {
  raf = 0
  const loudest = read()
  let target = 0
  if (loudest) {
    peak = Math.max(peak * 0.996, loudest, 0.25)
    for (let i = 0; i < BANDS; i += 1) signal.bins[i] += (Math.min(1, raw[i] / peak) - signal.bins[i]) * 0.55
    let low = 0
    for (let i = 2; i < 14; i += 1) low += signal.bins[i]
    low /= 12
    if (low - prevLow > 0.07) signal.kick = 1
    prevLow = low * 0.6 + prevLow * 0.4
    // Level follows how the bass moves against its own recent average, so steady music
    // breathes around the middle and beats stand out, whatever the song's loudness.
    avgLow += (low - avgLow) * 0.02
    target = Math.min(1, Math.max(0.05, 0.35 + (low - avgLow) * 2.2))
  } else {
    for (let i = 0; i < BANDS; i += 1) signal.bins[i] *= 0.9
  }
  signal.live = Boolean(loudest)
  signal.level += (target - signal.level) * (target > signal.level ? 0.45 : 0.07)
  if (signal.level < 0.0005) signal.level = 0
  signal.kick = signal.kick < 0.001 ? 0 : signal.kick * 0.88

  const lvl = signal.level.toFixed(3)
  const kick = signal.kick.toFixed(3)
  for (const el of watched) {
    el.style.setProperty('--lvl', lvl)
    el.style.setProperty('--kick', kick)
  }
  const seconds = ms / 1000
  for (const callback of frameSubs) callback(seconds)
  start()
}

function start() {
  if (raf || (!frameSubs.size && !watched.size) || !motionAllowed()) return
  raf = requestAnimationFrame(step)
}

function stopWhenIdle() {
  if (raf && !frameSubs.size && !watched.size) {
    cancelAnimationFrame(raf)
    raf = 0
  }
}

/** Calls `callback(seconds)` every frame while subscribed. Returns the unsubscribe function. */
export function onFrame(callback) {
  frameSubs.add(callback)
  start()
  return () => {
    frameSubs.delete(callback)
    stopWhenIdle()
  }
}

/** Writes --lvl and --kick on `el` every frame while subscribed. Returns the unsubscribe function. */
export function watch(el) {
  if (!el) return () => {}
  watched.add(el)
  start()
  return () => {
    watched.delete(el)
    stopWhenIdle()
  }
}

export const isRunning = () => raf !== 0

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && raf) {
      cancelAnimationFrame(raf)
      raf = 0
    } else start()
  })
}
