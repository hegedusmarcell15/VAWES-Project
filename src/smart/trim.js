// Where a song starts and ends when you cut it. No DOM, no React.

export const MIN_LEFT = 10 // At least this many seconds must remain.

/** "1:23.5" or "83.5" -> 83.5. Empty -> 0. Not a time -> null. */
export function parseTime(text) {
  const value = String(text ?? '').trim().replace(',', '.')
  if (!value) return 0
  const match = value.match(/^(?:(\d{1,3}):)?(\d{1,5}(?:\.\d+)?)$/)
  if (!match || (match[1] != null && Number(match[2]) >= 60)) return null
  return Math.round((Number(match[1] ?? 0) * 60 + Number(match[2])) * 10) / 10
}

/** 83.5 -> "1:23.5", 83 -> "1:23" */
export function formatTime(seconds) {
  const tenths = Math.max(0, Math.round((Number(seconds) || 0) * 10))
  const rest = tenths % 600
  const tenth = rest % 10
  return `${Math.floor(tenths / 600)}:${String(Math.floor(rest / 10)).padStart(2, '0')}${tenth ? `.${tenth}` : ''}`
}

/**
 * What to save: { trim } or { error: 'late' | 'short' }. `end` 0 means the end of the song, duration 0 means unknown.
 * trim is null when the whole song plays.
 */
export function checkTrim({ start, end, duration }) {
  if (duration && start >= duration) return { error: 'late' }
  const last = duration && (!end || end > duration - 0.5) ? 0 : end
  if (!start && !last) return { trim: null }
  const stop = last || duration
  if (stop && stop - start < MIN_LEFT) return { error: 'short' }
  return { trim: { start, end: last } }
}
