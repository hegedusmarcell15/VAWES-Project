// Three-band equalizer settings: bass (low shelf 120 Hz), mid (peak 1 kHz), treble (high shelf 8 kHz).

export const EQ_BANDS = [
  { key: 'bass', type: 'lowshelf', frequency: 120 },
  { key: 'mid', type: 'peaking', frequency: 1000, q: 0.9 },
  { key: 'treble', type: 'highshelf', frequency: 8000 },
]
export const EQ_LIMIT = 12

export const EQ_PRESETS = {
  flat: { bass: 0, mid: 0, treble: 0 },
  bass: { bass: 7, mid: 0, treble: -1 },
  vocal: { bass: -2, mid: 4, treble: 2 },
  treble: { bass: -1, mid: 0, treble: 6 },
  loudness: { bass: 5, mid: -2, treble: 4 },
}

const clampGain = (value) => {
  const number = Number(value)
  if (!Number.isFinite(number)) return 0
  return Math.max(-EQ_LIMIT, Math.min(EQ_LIMIT, Math.round(number)))
}

export function normalizeEq(value) {
  return {
    bass: clampGain(value?.bass),
    mid: clampGain(value?.mid),
    treble: clampGain(value?.treble),
  }
}

/** The preset these gains match, or 'custom'. */
export function presetFor(gains) {
  const eq = normalizeEq(gains)
  const match = Object.entries(EQ_PRESETS).find(([, preset]) =>
    EQ_BANDS.every(({ key }) => preset[key] === eq[key]))
  return match ? match[0] : 'custom'
}
