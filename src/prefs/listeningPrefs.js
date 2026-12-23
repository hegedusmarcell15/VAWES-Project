// What you never want to hear, what you want less of, and where your songs start and end. No DOM, no React.

export const emptyPrefs = {
  blockedSongs: [],
  blockedArtists: [],
  lessArtists: [],
  trims: {}, // songId -> { start, end } in seconds; end 0 means "play to the end"
  hideAi: false,
}

const idList = (value) => (Array.isArray(value) ? [...new Set(value.map(String))].slice(0, 2000) : [])

/** Turns saved data (which can be old or damaged) into complete preferences. */
export function normalizePrefs(value) {
  const saved = value && typeof value === 'object' ? value : {}
  const trims = {}
  Object.entries(saved.trims ?? {}).forEach(([songId, trim]) => {
    const start = Math.max(0, Number(trim?.start) || 0)
    const end = Math.max(0, Number(trim?.end) || 0)
    if ((start || end) && (!end || end > start)) trims[songId] = { start, end }
  })
  return {
    blockedSongs: idList(saved.blockedSongs),
    blockedArtists: idList(saved.blockedArtists),
    lessArtists: idList(saved.lessArtists),
    trims,
    hideAi: Boolean(saved.hideAi),
  }
}

export const toggleId = (list, id) => (list.includes(String(id)) ? list.filter((item) => item !== String(id)) : [...list, String(id)])

/** True when a song should be skipped: you blocked it or its artist, or you hide AI music. */
export function isHidden(song, prefs) {
  if (!song) return false
  return prefs.blockedSongs.includes(String(song.id))
    || (song.artist_id != null && prefs.blockedArtists.includes(String(song.artist_id)))
    || Boolean(prefs.hideAi && song.is_ai)
}
