import { artistNames } from './artists.js'

// The server makes a new album for every mix of artists: "UTOPIA" by "Travis Scott" and
// "UTOPIA" by "Travis Scott, SZA". These helpers join them into one album again.

const lower = (text) => String(text ?? '').trim().toLowerCase()
const namesOf = (album) => artistNames(album.artist).map(lower)
const shareArtist = (one, two) => namesOf(one).some((name) => namesOf(two).includes(name))

/** Groups the albums that have the same title and at least one artist in common. */
function groupAlbums(albums) {
  const byTitle = new Map()
  for (const album of albums) {
    const title = lower(album.title)
    const groups = byTitle.get(title) ?? []
    const matching = groups.filter((group) => group.some((item) => shareArtist(item, album)))
    const others = groups.filter((group) => !matching.includes(group))
    byTitle.set(title, [...others, [...matching.flat(), album]])
  }
  return [...byTitle.values()].flat()
}

/** One album from its parts. It belongs to the artists who are on every part. */
function joinParts(parts) {
  if (parts.length === 1) return parts[0]
  const biggest = [...parts].sort((a, b) => b.tracks - a.tracks)[0]
  const everywhere = artistNames(biggest.artist).filter((name) => parts.every((part) => namesOf(part).includes(lower(name))))
  const artist = everywhere.join(', ') || artistNames(biggest.artist)[0]
  const main = parts.find((part) => lower(part.artist) === lower(artist)) ?? biggest
  const sum = (field) => parts.reduce((total, part) => total + (Number(part[field]) || 0), 0)
  return {
    ...main,
    artist,
    cover_url: main.cover_url ?? parts.find((part) => part.cover_url)?.cover_url ?? null,
    duration_sec: sum('duration_sec'),
    tracks: sum('tracks'),
    // Every id it had, so old links still open it.
    ids: parts.map((part) => String(part.id)),
  }
}

/** Joins the split albums, and gives their songs the id of the joined one. */
export function joinAlbums(albums, songs) {
  const joined = groupAlbums(albums).map(joinParts)
  const newId = new Map(joined.flatMap((album) => (album.ids ?? []).map((id) => [id, album.id])))
  return {
    albums: joined,
    songs: songs.map((song) => {
      const id = newId.get(String(song.album_id))
      return id === undefined ? song : { ...song, album_id: id }
    }),
  }
}

/** The album of a page address, also for the old id of a joined album. */
export const findAlbum = (catalog, id) =>
  catalog.albums.find((album) => String(album.id) === String(id) || album.ids?.includes(String(id)))

/** The albums where this artist is the main one. */
export const albumsOfArtist = (albums, name) => albums.filter((album) => namesOf(album)[0] === lower(name))
