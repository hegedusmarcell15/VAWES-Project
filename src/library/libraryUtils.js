import { norm } from '../catalogUtils.js'

// What the Library page remembers in this browser, separately for every user.
const DEFAULTS = { pinned: [], played: {}, filter: 'all', sort: 'recent', view: 'grid' }
const storageKey = (userId) => `vawes-library:${userId ?? 'guest'}`

export function loadLibrary(userId) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(userId)) ?? '{}')
    return {
      ...DEFAULTS,
      ...saved,
      pinned: Array.isArray(saved?.pinned) ? saved.pinned : [],
      played: saved?.played && typeof saved.played === 'object' ? saved.played : {},
    }
  } catch {
    return DEFAULTS
  }
}

/** Saves some of the settings and returns all of them. */
export function saveLibrary(userId, changes) {
  const next = { ...loadLibrary(userId), ...changes }
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(next))
  } catch {
    // Storage is full or blocked: the page still works, it just forgets.
  }
  return next
}

/** Call this whenever a playlist starts playing, so "Recent" can sort by it. */
export function rememberPlayed(userId, playlistId) {
  const { played } = loadLibrary(userId)
  return saveLibrary(userId, { played: { ...played, [playlistId]: Date.now() } })
}

/** 'mine' (you own it), 'shared' (you were invited to it) or 'vawes' (made by VAWES). */
export function kindOf(playlist) {
  if (playlist.type !== 'mine') return 'vawes'
  return playlist.is_owner === false ? 'shared' : 'mine'
}

/** The playlist's songs, in order. Songs that are no longer in the catalog are left out. */
export function songsOf(playlist, songsById) {
  return (playlist.song_ids ?? []).map((id) => songsById.get(String(id))).filter(Boolean)
}

/** The pictures of a playlist: its own photo, or else up to four different song covers. */
export function coversOf(playlist, songs) {
  if (playlist.cover_url) return [playlist.cover_url]
  const covers = [...new Set(songs.map((song) => song.cover_url).filter(Boolean))]
  return covers.length >= 4 ? covers.slice(0, 4) : covers.slice(0, 1)
}

/** The picture of an album or an artist: its own, or else the cover of one of its `songs`. */
export function coverOf(item, songs) {
  const cover = item.cover_url ?? songs.find((song) => song.cover_url)?.cover_url
  return cover ? [cover] : []
}

/** True when the player's queue holds exactly this playlist, in any order. */
export function isQueued(songs, queue) {
  if (!songs.length || songs.length !== queue.length) return false
  const ids = new Set(queue.map((song) => String(song.id)))
  return songs.every((song) => ids.has(String(song.id)))
}

const SORTS = {
  // Played last comes first. Lists that were never played follow, the newest one first.
  recent: (a, b) => b.playedAt - a.playedAt || b.index - a.index,
  added: (a, b) => b.index - a.index,
  name: (a, b) => a.playlist.name.localeCompare(b.playlist.name, 'hu'),
  length: (a, b) => b.playlist.minutes - a.playlist.minutes,
}

/**
 * The rows the Library page shows: filtered, searched and sorted, pinned ones first.
 * The search also looks inside the playlists; `match` is the song it found there.
 */
export function arrangeLibrary({ playlists, songsById, query = '', filter, sort, pinned, played }) {
  const search = norm(query)
  return playlists
    .map((playlist, index) => {
      const songs = songsOf(playlist, songsById)
      const nameMatches = norm(playlist.name).includes(search)
      return {
        playlist,
        songs,
        index,
        kind: kindOf(playlist),
        pinned: pinned.includes(String(playlist.id)),
        playedAt: played[playlist.id] ?? 0,
        match: nameMatches ? null : songs.find((song) => norm(`${song.title} ${song.artist}`).includes(search)),
        found: nameMatches,
      }
    })
    .filter((row) => (filter === 'all' || row.kind === filter) && (row.found || row.match))
    .sort((a, b) => b.pinned - a.pinned || (SORTS[sort] ?? SORTS.recent)(a, b))
}
