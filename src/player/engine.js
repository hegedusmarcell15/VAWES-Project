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
  let eq = normalizeEq(null)
  const fadeTimers = new Map()
  // Live remix: all decks -> bass boost -> EQ, and next to it bass boost -> echo of a hall -> EQ.
  let remix = null
  let remixBass = null
  let reverb = null
  let reverbLevel = null
  let eqInput = null

  /** The echo of a big hall: noise that fades out over 2.5 seconds. */
  function hallSound() {
    const length = Math.round(context.sampleRate * 2.5)
    const sound = context.createBuffer(2, length, context.sampleRate)
    for (let channel = 0; channel < 2; channel += 1) {
      const data = sound.getChannelData(channel)
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3
    }
    return sound
  }

  function applyRemix() {
    if (!context) return
    const now = context.currentTime
    remixBass.gain.setTargetAtTime(remix?.bass ?? 0, now, 0.05)
    // The hall costs some work, so it only exists once someone uses it.
    if (remix?.reverb > 0 && !reverb) {
      reverb = context.createConvolver()
      reverb.buffer = hallSound()
      reverbLevel = context.createGain()
      reverbLevel.gain.value = 0
      reverb.connect(reverbLevel)
      reverbLevel.connect(eqInput)
      remixBass.connect(reverb)
    }
    reverbLevel?.gain.setTargetAtTime(remix?.reverb ?? 0, now, 0.05)
    if (!remix?.reverb && reverb) {
      remixBass.disconnect(reverb)
      reverb.disconnect()
      reverbLevel.disconnect()
      reverb = null
      reverbLevel = null
    }
  }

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
        filters[band.key] = filter
        input = filter
      }
      eqInput = input
      remixBass = context.createBiquadFilter()
      remixBass.type = 'lowshelf'
      remixBass.frequency.value = 110
      remixBass.gain.value = 0
      remixBass.connect(eqInput)
      input = remixBass
      decks.forEach((deck, index) => {
        const source = context.createMediaElementSource(deck)
        const gain = context.createGain()
        gain.gain.value = index === 0 ? 1 : 0
        source.connect(gain)
        gain.connect(input)
        gains[index] = gain
      })
      applyRemix()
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
    get canBlend() {
      return Boolean(context)
    },
    /** Remix settings from src/remix/remix.js, or null. Speed is set by the player. */
    setRemix(value) {
      remix = value
      applyRemix()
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
