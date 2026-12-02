// Helpers for the "Recently played" shelves (Home + profile pages).

export const RECENT_EVENT = 'vawes:recent-updated'

export function notifyRecentChanged() {
  try {
    window.dispatchEvent(new Event(RECENT_EVENT))
  } catch {
    // Non-browser environments (tests) have no window.
  }
}

// The API returns lowercase JSON keys (id, title, cover_url...). Older code read
// PascalCase keys, so accept both to stay safe.
const pick = (item, ...keys) => {
  for (const key of keys) if (item?.[key] != null) return item[key]
  return undefined
}

// Turns raw history rows (newest first, may contain repeats) into a unique list of
// playable catalog songs. Rows are resolved against the catalog because only
// catalog songs carry the audio source; rows whose song is gone are dropped.
export function resolveRecentSongs(items, catalogSongs, limit = 6) {
  const byId = new Map(catalogSongs.map((song) => [String(song.id), song]))
  const seen = new Set()
  const result = []
  for (const item of items ?? []) {
    const id = pick(item, 'id', 'Id')
    if (id == null || seen.has(String(id))) continue
    const song = byId.get(String(id))
    if (!song) continue
    seen.add(String(id))
    result.push(song)
    if (result.length >= limit) break
  }
  return result
}

// Local fallback: ids kept by the player (newest first).
export function resolveRecentIds(ids, catalogSongs, limit = 6) {
  return resolveRecentSongs((ids ?? []).map((id) => ({ id })), catalogSongs, limit)
}
