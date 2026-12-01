import { apiBaseUrl, apiGet } from './client.js'

// Fetch synced lyrics from LRCLib (free, no API key required).
// Returns { syncedLyrics, plainLyrics } or null if not found.
export async function fetchLyrics(song) {
  if (!song) return null

  const params = new URLSearchParams({
    artist_name: song.Artist,
    track_name: song.Title,
    ...(song.Album ? { album_name: song.Album } : {}),
    ...(song.DurationSec ? { duration: String(song.DurationSec) } : {}),
  })

  try {
    const response = await fetch(`https://lrclib.net/api/get?${params}`, {
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return null
    const data = await response.json()
    return {
      syncedLyrics: data.syncedLyrics || null,
      plainLyrics: data.plainLyrics || null,
    }
  } catch {
    return null
  }
}

// Parse LRC synced lyrics into [{ time, text }] array sorted by time.
export function parseSyncedLyrics(syncedLyrics) {
  if (!syncedLyrics) return []

  const lines = syncedLyrics.split('\n')
  const parsed = []

  for (const line of lines) {
    const match = line.match(/^\[(\d{2}):(\d{2})\.(\d{2,3})\](.*)$/)
    if (!match) continue
    const minutes = Number(match[1])
    const seconds = Number(match[2])
    const ms = Number(match[3].padEnd(3, '0'))
    const time = minutes * 60 + seconds + ms / 1000
    const text = match[4].trim()
    if (text) parsed.push({ time, text })
  }

  return parsed.sort((a, b) => a.time - b.time)
}
