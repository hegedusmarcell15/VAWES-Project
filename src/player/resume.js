// Where a song picks up again when "resume" is on. Pure, no DOM.

/**
 * The spot (seconds) to resume a song from, or 0 to start from the top. The first 5 seconds and
 * the end of the song don't count; with crossfade on, the end includes the crossfade, so a song
 * that was left while fading into the next one doesn't jump straight into that next one again.
 */
export function resumeFrom(saved, total, crossfadeSeconds = 0) {
  const value = Number(saved)
  if (!Number.isFinite(value) || value < 5) return 0
  const length = Number(total) || 0
  if (length && value > length - Math.max(5, (Number(crossfadeSeconds) || 0) + 5)) return 0
  return value
}
