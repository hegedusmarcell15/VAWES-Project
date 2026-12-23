import { buildIndex, chosenIds, matchRows } from '../movein/matchSongs.js'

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

export function downloadText(name, text) {
  downloadBlob(`${safeFilename(name)}.txt`, text, 'text/plain')
}

// Create a new playlist from imported data and add matching catalog songs.
// `createPlaylist`, `updatePlaylist` are passed in from CatalogContext.
export async function importPlaylistJson(jsonText, catalogSongs, { createPlaylist, updatePlaylist }) {
  let data
  try {
    data = JSON.parse(jsonText)
  } catch {
    throw new Error('Invalid JSON file.')
  }

  const name = String(data?.name || 'Imported playlist').trim().slice(0, 150) || 'Imported playlist'
  const rows = (Array.isArray(data?.songs) ? data.songs : []).map((song) => ({
    id: String(song?.id ?? ''),
    title: String(song?.title ?? ''),
    artist: String(song?.artist ?? ''),
    album: String(song?.album ?? ''),
    durationSec: Number(song?.duration_sec) || 0,
  }))
  const results = matchRows(buildIndex(catalogSongs), rows)
  const unmatched = results.filter((result) => !result.song).map((result) => result.row.title || 'Unknown track')

  const created = await createPlaylist(name)
  await updatePlaylist(created.id, { song_ids: chosenIds(results), is_public: Boolean(data?.isPublic) }, { undo: false })

  return { name, matched: rows.length - unmatched.length, unmatched, total: rows.length, playlistId: created.id }
}
