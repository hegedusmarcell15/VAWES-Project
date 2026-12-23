// The rules behind "continue on another device". No DOM, no React.

export const DAY_MS = 24 * 60 * 60 * 1000
const REPORT_EVERY_MS = 15_000
const SEEK_SECONDS = 3
const QUEUE_LIMIT = 200

const sameId = (a, b) => a != null && b != null && String(a) === String(b)

/** "Chrome on Windows", "iPhone"... `app`: the VAWES desktop app instead of a browser. */
export function deviceName(userAgent = '', touch = false, app = false) {
  if (/iPhone|iPod/.test(userAgent)) return 'iPhone'
  // An iPad says it is a Mac, but a Mac has no touch screen.
  if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && touch)) return 'iPad'
  const system = /Android/.test(userAgent) ? 'Android'
    : /Windows/.test(userAgent) ? 'Windows'
      : /Macintosh/.test(userAgent) ? 'Mac'
        : /CrOS/.test(userAgent) ? 'ChromeOS'
          : /Linux/.test(userAgent) ? 'Linux' : ''
  const browser = app ? 'VAWES'
    : /Edg/.test(userAgent) ? 'Edge'
      : /OPR\//.test(userAgent) ? 'Opera'
        : /SamsungBrowser/.test(userAgent) ? 'Samsung Internet'
          : /Firefox/.test(userAgent) ? 'Firefox'
            : /Chrome/.test(userAgent) ? 'Chrome'
              : /Safari/.test(userAgent) ? 'Safari' : 'VAWES'
  return system ? `${browser} on ${system}` : browser
}

/** The server says how old a state is; keep the moment itself, so it stays right while time passes. */
export function readDevices(list, now = Date.now()) {
  if (!Array.isArray(list)) return []
  return list
    .filter((device) => device?.deviceId)
    .map((device) => ({ ...device, queueIds: device.queueIds ?? [], seenAt: now - Math.max(0, Number(device.ageMs) || 0) }))
}

/** Where that device is in the song now, in seconds. An offline device has stopped where it was. */
export function positionNow(device, now = Date.now(), duration = 0) {
  const saved = Math.max(0, Number(device.position) || 0)
  const position = device.playing && device.online ? saved + Math.max(0, now - device.seenAt) / 1000 : saved
  return duration > 0 ? Math.min(position, duration) : position
}

/** The other device whose music is worth offering here, or null. */
export function pickOffer(devices, { deviceId, lastPlayedAt = 0, now = Date.now(), knowsSong = () => true }) {
  const candidates = devices.filter((device) => (
    device.deviceId !== deviceId
    && device.songId != null
    && now - device.seenAt < DAY_MS
    && device.seenAt > lastPlayedAt
    && knowsSong(device.songId)
  ))
  const isLive = (device) => Number(Boolean(device.playing && device.online))
  candidates.sort((a, b) => isLive(b) - isLive(a) || b.seenAt - a.seenAt)
  return candidates[0] ?? null
}

/** Songs for these ids, in the same order. Ids that are not in the catalog are left out. */
export function songsByIds(songs, ids) {
  const byId = new Map(songs.map((song) => [String(song.id), song]))
  return (Array.isArray(ids) ? ids : []).map((id) => byId.get(String(id))).filter(Boolean)
}

/** The current song and what comes after it, as ids. */
export function queueIdsFrom(queue, song) {
  const at = queue.findIndex((item) => sameId(item.id, song?.id))
  const rest = at < 0 ? queue : queue.slice(at + 1)
  return [song, ...rest].filter(Boolean).slice(0, QUEUE_LIMIT).map((item) => String(item.id))
}

/** Should the server hear about this? On a new song, play/pause, a jump, and every 15 s while playing. */
export function shouldReport(last, next) {
  if (!last) return true
  if (!sameId(last.songId, next.songId) || last.playing !== next.playing) return true
  const seconds = (next.at - last.at) / 1000
  const expected = last.position + (last.playing ? seconds * (last.rate || 1) : 0)
  if (Math.abs(next.position - expected) > SEEK_SECONDS) return true
  return next.playing && next.at - last.at >= REPORT_EVERY_MS
}
