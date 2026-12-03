import { apiGet } from './client.js'

// Serialize a playlist + its songs to a portable JSON object.
export function serializePlaylist(playlist, songs) {
  return {
    version: 1,
    name: playlist.name ?? '',
    color: playlist.color ?? 'violet',
    coverUrl: playlist.cover_url ?? null,
    isPublic: Boolean(playlist.is_public),
    songs: songs.map((song) => ({
      id: String(song.id),
      title: song.title,
      artist: song.artist,
      album: song.album ?? '',
      duration_sec: song.duration_sec ?? 0,
    })),
  }
}

// Build a plain-text track list (one line per song: "Title - Artist").
export function toPlainText(playlist, songs, header = '') {
  const lines = songs.map((song) => `${song.title} - ${song.artist}`)
  return [header, ...lines].filter(Boolean).join('\n')
}

function downloadBlob(filename, text, mime = 'application/json') {
  const blob = new Blob([text], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

function safeFilename(name) {
  return (name || 'playlist').replace(/[^a-z0-9-_]+/gi, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'playlist'
}

export function exportPlaylistJson(playlist, songs) {
  const data = serializePlaylist(playlist, songs)
  downloadBlob(`${safeFilename(playlist.name)}.vawes.json`, JSON.stringify(data, null, 2))
}

export function exportPlaylistText(playlist, songs) {
  const text = toPlainText(playlist, songs, `# ${playlist.name}\n`)
  downloadBlob(`${safeFilename(playlist.name)}.txt`, text, 'text/plain')
}

// Normalize an imported song record for matching against the catalog.
function normKey(s) {
  return (s || '').toLowerCase().trim().replace(/\s+/g, ' ')
}

// Match an imported song to a catalog song by id first, then title+artist, then title.
export function matchCatalogSong(catalogSongs, imported) {
  const byId = imported.id && catalogSongs.find((s) => String(s.id) === String(imported.id))
  if (byId) return byId

  const titleKey = normKey(imported.title)
  const artistKey = normKey(imported.artist)

  const exact = catalogSongs.find((s) =>
    normKey(s.title) === titleKey && normKey(s.artist) === artistKey)
  if (exact) return exact

  const titleOnly = catalogSongs.find((s) => normKey(s.title) === titleKey)
  return titleOnly ?? null
}

// Create a new playlist from imported data and add matching catalog songs.
// `createPlaylist`, `updatePlaylist` are passed in from CatalogContext.
export async function importPlaylistJson(
  jsonText,
  catalogSongs,
  { createPlaylist, updatePlaylist },
) {
  let data
  try {
    data = JSON.parse(jsonText)
  } catch {
    throw new Error('Invalid JSON file.')
  }

  const name = (data.name || 'Imported playlist').trim() || 'Imported playlist'
  const importedSongs = Array.isArray(data.songs) ? data.songs : []

  // Resolve which imported songs exist in this catalog.
  const matchedIds = []
  const unmatched = []
  for (const imported of importedSongs) {
    const match = matchCatalogSong(catalogSongs, imported)
    if (match) matchedIds.push(String(match.id))
    else unmatched.push(imported.title || 'Unknown track')
  }

  // Create the playlist.
  const created = await createPlaylist(name)
  const playlistId = created?.id

  if (playlistId && matchedIds.length > 0) {
    // Set song order + membership in one shot.
    await updatePlaylist(playlistId, {
      song_ids: matchedIds,
      name,
      isPublic: Boolean(data.isPublic),
    })
  } else if (playlistId && data.isPublic) {
    await updatePlaylist(playlistId, { name, is_public: true })
  }

  return {
    name,
    matched: matchedIds.length,
    unmatched,
    total: importedSongs.length,
    playlistId,
  }
}
