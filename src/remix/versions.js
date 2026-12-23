// Saved remixes ("My versions") and the code in a shared link. No DOM, no React.
import { normalizeRemix } from './remix.js'

const NAME_LENGTH = 60
const VERSION_LIMIT = 100

/** What is saved in the browser, without damaged entries. */
export function normalizeVersions(value) {
  if (!Array.isArray(value)) return []
  return value
    .filter((item) => item && item.id != null && item.songId != null && normalizeRemix(item.remix))
    .slice(0, VERSION_LIMIT)
    .map((item) => ({
      id: String(item.id),
      songId: String(item.songId),
      name: cleanName(item.name) || '…',
      remix: normalizeRemix({ ...item.remix, songId: item.songId }),
    }))
}

export const cleanName = (name) => String(name ?? '').trim().slice(0, NAME_LENGTH)

/** Which preset these settings are, or null. */
export function presetOf(remix, presets) {
  if (!remix) return null
  const same = (preset) => ['speed', 'pitch', 'reverb', 'bass'].every((key) => preset[key] === remix[key])
  return Object.keys(presets).find((name) => same(presets[name])) ?? null
}

/** "82.1.45.20.17": speed %, voice changes (1/0), reverb %, bass in tenths of a dB, song id. */
export function encodeRemix(songId, value) {
  const remix = normalizeRemix(value)
  if (songId == null || !remix) return ''
  return [
    Math.round(remix.speed * 100),
    remix.pitch ? 1 : 0,
    Math.round(remix.reverb * 100),
    Math.round(remix.bass * 10),
    songId,
  ].join('.')
}

/** The settings from a link, limited to that one song. null when the link is damaged. */
export function decodeRemix(code) {
  const match = /^(\d{1,3})\.([01])\.(\d{1,3})\.(\d{1,3})\.([\w-]{1,100})$/.exec(String(code ?? ''))
  if (!match) return null
  const [, speed, pitch, reverb, bass, songId] = match
  return normalizeRemix({ speed: speed / 100, pitch: pitch === '1', reverb: reverb / 100, bass: bass / 10, songId })
}
