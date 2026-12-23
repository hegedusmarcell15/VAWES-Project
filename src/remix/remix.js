// A remix is only slider settings, never a new audio file. No DOM, no React.

export const REMIX_PRESETS = {
  slowed: { speed: 0.82, pitch: true, reverb: 0.45, bass: 2 },
  spedUp: { speed: 1.25, pitch: true, reverb: 0, bass: 0 },
  bass: { speed: 1, pitch: true, reverb: 0, bass: 9 },
  hall: { speed: 1, pitch: true, reverb: 0.7, bass: 0 },
}

const between = (value, min, max, fallback) => {
  const number = Number(value)
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback
}

/**
 * speed 0.5-1.5, pitch (true: the voice gets deeper or higher with the speed, like a record),
 * reverb 0-1, bass 0-12 dB. `songId` limits it to one song; without it the remix stays on. null = no remix.
 */
export function normalizeRemix(value) {
  if (!value || typeof value !== 'object') return null
  return {
    speed: between(value.speed, 0.5, 1.5, 1),
    pitch: value.pitch !== false,
    reverb: between(value.reverb, 0, 1, 0),
    bass: between(value.bass, 0, 12, 0),
    songId: value.songId == null ? null : String(value.songId),
  }
}
