// Two-deck audio engine: two <audio> elements, each with its own gain, both feeding one EQ chain.
// The player always talks to the "active" deck; crossfade starts the next song on the other deck
// and ramps the two gains. Web Audio is built lazily (it needs a user gesture) and if it can't be
// built, the decks still play directly, just without EQ and with a plain cut instead of a blend.

import { EQ_BANDS, normalizeEq } from './eq.js'

export function createAudioEngine() {
  const decks = [new Audio(), new Audio()]
  decks.forEach((deck) => {
    deck.preload = 'metadata'
    // Needed so Web Audio can read cross-origin streams (the API sends CORS headers for the app).
    deck.crossOrigin = 'anonymous'
  })

  let context = null
  let failed = false
  const gains = []
  const filters = {}
  let analyser = null
  let eq = normalizeEq(null)
  const fadeTimers = new Map()

  function build() {
    if (context || failed) return context
    const AudioContextClass = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
    if (!AudioContextClass) {
      failed = true
      return null
    }
    try {
      context = new AudioContextClass({ latencyHint: 'playback' })
      let input = context.destination
      // Chain from the speakers backwards: deck gains -> bass -> mid -> treble -> destination.
      for (const band of [...EQ_BANDS].reverse()) {
        const filter = context.createBiquadFilter()
        filter.type = band.type
        filter.frequency.value = band.frequency
        if (band.q) filter.Q.value = band.q
        filter.gain.value = eq[band.key]
        filter.connect(input)
        if (input === context.destination) {
          // Tap the end of the chain for the profile effects' music signal.
          analyser = context.createAnalyser()
          analyser.fftSize = 2048
          analyser.smoothingTimeConstant = 0.72
          filter.connect(analyser)
        }
        filters[band.key] = filter
        input = filter
      }
      decks.forEach((deck, index) => {
        const source = context.createMediaElementSource(deck)
        const gain = context.createGain()
        gain.gain.value = index === 0 ? 1 : 0
        source.connect(gain)
        gain.connect(input)
        gains[index] = gain
      })
    } catch {
      failed = true
      context = null
    }
    return context
  }

  const indexOf = (deck) => decks.indexOf(deck)

  function cancelFade(deck) {
    const timer = fadeTimers.get(deck)
    if (timer) window.clearTimeout(timer)
    fadeTimers.delete(deck)
  }

  /** Set a deck's level now (1 = audible, 0 = silent). */
  function setLevel(deck, level) {
    cancelFade(deck)
    const gain = gains[indexOf(deck)]
    if (!gain || !context) return
    gain.gain.cancelScheduledValues(context.currentTime)
    gain.gain.setValueAtTime(level, context.currentTime)
  }

  /** Ramp a deck's level over `seconds`; `onDone` runs when the ramp is over. */
  function ramp(deck, from, to, seconds, onDone) {
    cancelFade(deck)
    const gain = gains[indexOf(deck)]
    if (gain && context) {
      const now = context.currentTime
      gain.gain.cancelScheduledValues(now)
      gain.gain.setValueAtTime(from, now)
      // Equal-power curves (sine in, cosine out) keep the loudness steady through a blend.
      const steps = 32
      const curve = new Float32Array(steps)
      for (let i = 0; i < steps; i += 1) {
        const angle = ((i / (steps - 1)) * Math.PI) / 2
        curve[i] = to > from
          ? from + (to - from) * Math.sin(angle)
          : to + (from - to) * Math.cos(angle)
      }
      try {
        gain.gain.setValueCurveAtTime(curve, now, Math.max(0.05, seconds))
      } catch {
        gain.gain.linearRampToValueAtTime(to, now + seconds)
      }
    }
    if (onDone) fadeTimers.set(deck, window.setTimeout(() => {
      fadeTimers.delete(deck)
      onDone()
    }, seconds * 1000 + 50))
  }

  return {
    decks,
    other: (deck) => decks[1 - indexOf(deck)],
    /** Build the graph (first call must come from a user gesture) and wake it if suspended. */
    wake() {
      const ctx = build()
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {})
      return Boolean(ctx)
    },
    /** The AnalyserNode at the end of the chain, or null before the first play. */
    get analyser() {
      return analyser
    },
    get canBlend() {
      return Boolean(context)
    },
    setLevel,
    ramp,
    cancelFade,
    setEq(value) {
      eq = normalizeEq(value)
      if (!context) return
      EQ_BANDS.forEach(({ key }) => {
        filters[key]?.gain.setTargetAtTime(eq[key], context.currentTime, 0.05)
      })
    },
  }
}
