// What the desktop app shows on Discord ("Listening to VAWES"), built from the
// current song. Links and images must be public https addresses, because
// Discord opens and loads them, not this app.

const site = (import.meta.env?.VITE_PUBLIC_ORIGIN || 'https://vawes.app').replace(/\/+$/, '')
const api = (import.meta.env?.VITE_PUBLIC_API_ORIGIN || 'https://api.vawes.app').replace(/\/+$/, '')

export function publicCover(cover) {
  if (!cover) return null
  if (cover.startsWith('/api')) return `${api}${cover}`
  return /^https:\/\//i.test(cover) ? cover : null
}

/** `userId`: whose listening friends can join from Discord, or null for nobody. */
export function presenceFor(song, { playing, elapsed, duration, speed, userId = null }) {
  if (!song?.title) return null
  const albumUrl = song.album_id != null ? `${site}/album/${encodeURIComponent(song.album_id)}` : null
  const artistUrl = song.artist_id != null ? `${site}/eloado/${encodeURIComponent(song.artist_id)}` : null
  return {
    title: String(song.title),
    artist: String(song.artist ?? ''),
    album: String(song.album ?? ''),
    cover: publicCover(song.cover_url),
    songUrl: albumUrl,
    albumUrl,
    artistUrl,
    joinUrl: userId == null ? null : `${site}/egyutt/${encodeURIComponent(userId)}`,
    // Whole seconds: the file's exact length arrives a moment after the song starts.
    durationSec: Math.round(Number(duration || song.duration_sec || 0)),
    positionSec: Number(elapsed || 0),
    speed: Number(speed || 1),
    playing: Boolean(playing),
  }
}

// A seek or a different song needs a new report; normal playback does not,
// because Discord runs the progress bar itself.
export function needsReport(previous, next, secondsSincePrevious) {
  if (!previous || !next) return previous !== next
  const { positionSec: a, ...restA } = previous
  const { positionSec: b, ...restB } = next
  if (JSON.stringify(restA) !== JSON.stringify(restB)) return true
  const expected = previous.playing ? a + secondsSincePrevious * previous.speed : a
  return Math.abs(b - expected) > 3
}
