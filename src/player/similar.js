// "Autoplay similar songs": what to queue when the queue runs out.

const same = (a, b) => a != null && b != null && String(a) === String(b)

function shuffled(items, random) {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/**
 * Songs like `seed`, best first: same artist, then same album, then songs sharing a playlist,
 * then anything else, then artists in `less` (each tier shuffled). Songs in `exclude` are skipped unless nothing else is left.
 */
export function pickSimilar(seed, songs, playlists = [], { exclude = [], less = [], limit = 10, random = Math.random } = {}) {
  const pool = (songs ?? []).filter((song) => !same(song.id, seed?.id))
  if (!pool.length) return []
  const excluded = new Set(exclude.map(String))
  const fresh = pool.filter((song) => !excluded.has(String(song.id)))
  const candidates = fresh.length ? fresh : pool

  const seedPlaylists = (playlists ?? []).filter((playlist) =>
    same(playlist.id, seed?.playlist) || (playlist.song_ids ?? []).some((id) => same(id, seed?.id)))
  const inSeedPlaylist = (song) => seedPlaylists.some((playlist) =>
    same(playlist.id, song.playlist) || (playlist.song_ids ?? []).some((id) => same(id, song.id)))

  const lessOf = new Set(less.map(String))
  const tierOf = (song) => {
    if (lessOf.has(String(song.artist_id))) return 4
    if (seed && same(song.artist_id, seed.artist_id)) return 0
    if (seed && same(song.album_id, seed.album_id)) return 1
    if (seed && inSeedPlaylist(song)) return 2
    return 3
  }
  const tiers = [[], [], [], [], []]
  candidates.forEach((song) => tiers[tierOf(song)].push(song))
  return tiers.flatMap((tier) => shuffled(tier, random)).slice(0, limit)
}

/** Why a song was picked: { kind: 'artist' | 'album' | 'playlist' | 'mix', from, name }. `from` is the song it was based on. */
export function whySimilar(seed, song, playlists = []) {
  const from = seed ? { id: seed.id, title: seed.title } : null
  if (seed && same(song.artist_id, seed.artist_id)) return { kind: 'artist', from, name: song.artist }
  if (seed && same(song.album_id, seed.album_id)) return { kind: 'album', from, name: song.album }
  const shared = seed && (playlists ?? []).find((playlist) => {
    const has = (item) => same(playlist.id, item.playlist) || (playlist.song_ids ?? []).some((id) => same(id, item.id))
    return has(seed) && has(song)
  })
  if (shared) return { kind: 'playlist', from, name: shared.name }
  return { kind: 'mix', from, name: '' }
}
