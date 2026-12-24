import { norm } from '../catalogUtils.js'

const idOf = (song) => String(song.id)

/**
 * Songs that would fit the playlist: by the artists that are in it the most.
 * An empty playlist has no artists yet, so there the songs you like decide (`likes`).
 * The artists take turns, so the first ten songs aren't all by the same one.
 */
export function suggestSongs(inList, songs, likes = [], limit = 30) {
  const inside = new Set(inList.map(idOf))
  const examples = inList.length ? inList : likes
  const count = new Map()
  examples.forEach((song) => count.set(song.artist, (count.get(song.artist) ?? 0) + 1))

  const free = songs.filter((song) => !inside.has(idOf(song)))
  const byArtist = [...count.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([artist]) => free.filter((song) => song.artist === artist))

  const picked = []
  const longest = Math.max(0, ...byArtist.map((list) => list.length))
  for (let turn = 0; turn < longest; turn += 1) {
    byArtist.forEach((list) => { if (list[turn]) picked.push(list[turn]) })
  }
  // Not enough? The newest songs fill it up.
  const chosen = new Set(picked.map(idOf))
  const rest = free.filter((song) => !chosen.has(idOf(song))).reverse()
  return [...picked, ...rest].slice(0, limit)
}

/** Songs with every typed word in the title, the artist or the album. A title that starts with it comes first. */
export function searchSongs(songs, query, limit = 60) {
  const text = norm(query).trim()
  if (!text) return songs.slice(0, limit)
  const words = text.split(/\s+/)
  const found = songs.filter((song) => {
    const all = norm(`${song.title} ${song.artist ?? ''} ${song.album ?? ''}`)
    return words.every((word) => all.includes(word))
  })
  const starts = (song) => (norm(song.title).startsWith(text) ? 0 : 1)
  return found.sort((a, b) => starts(a) - starts(b)).slice(0, limit)
}

const byText = (key) => (a, b) => (a[key] ?? '').localeCompare(b[key] ?? '', 'hu')
const ORDERS = {
  title: byText('title'),
  artist: byText('artist'),
  album: byText('album'),
  length: (a, b) => a.duration_sec - b.duration_sec,
}

/** The songs in another order. 'own' is the order of the playlist itself. */
export function orderSongs(songs, sort) {
  return ORDERS[sort] ? [...songs].sort(ORDERS[sort]) : songs
}

const uploadedAt = (song) => Date.parse(song.uploaded_at ?? '') || 0

export function newestFirst(songs) {
  return [...songs].sort((a, b) => uploadedAt(b) - uploadedAt(a))
}
