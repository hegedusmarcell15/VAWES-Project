// A song with guests has one artist text, like "Akon, Eminem". These helpers find each artist in it.

// The only artist whose own name has ", " in it.
const COMMA_NAME = 'Tyler, The Creator'

const lower = (text) => String(text ?? '').toLowerCase()

/** "Akon, Eminem" -> ["Akon", "Eminem"]. The main artist is first. */
export function artistNames(text) {
  const names = []
  let rest = String(text ?? '')
  while (rest) {
    const tyler = lower(rest).startsWith(lower(COMMA_NAME))
    const end = rest.indexOf(', ', tyler ? COMMA_NAME.length : 0)
    names.push(end < 0 ? rest : rest.slice(0, end))
    rest = end < 0 ? '' : rest.slice(end + 2)
  }
  return names.map((name) => name.trim()).filter(Boolean)
}

/** Every artist on their own, once. Artists who are only ever listed with others get an entry too. */
export function singleArtists(artists) {
  const saved = new Map(artists.map((artist) => [lower(artist.name), artist]))
  const single = new Map()
  for (const artist of artists) {
    for (const name of artistNames(artist.name)) {
      if (!single.has(lower(name))) single.set(lower(name), saved.get(lower(name)) ?? { id: name, name, cover_url: null })
    }
  }
  return [...single.values()]
}

/** The artist of a page address: an id, a name, or the id of an old "Akon, Eminem" page. */
export function findArtist(catalog, id) {
  const wanted = lower(id)
  const found = catalog.singleArtists.find((artist) => lower(artist.id) === wanted)
    ?? catalog.singleArtists.find((artist) => lower(artist.name) === wanted)
  if (found) return found
  // An old page of several artists opens the main one.
  const together = catalog.artists.find((artist) => lower(artist.id) === wanted)
  const main = lower(artistNames(together?.name)[0])
  return catalog.singleArtists.find((artist) => lower(artist.name) === main)
}

/** The artist's own songs and the ones where they are a guest. */
export function songsOfArtist(songs, artist) {
  const name = lower(artist.name)
  return songs.filter((song) => artistNames(song.artist).some((item) => lower(item) === name))
}
