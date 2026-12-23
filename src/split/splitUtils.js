// Pure list changes for the page with two playlists. `ids` are song ids as strings.
// `beforeId` is the song to put them in front of; null means the end of the list.

function insertBefore(ids, songs, beforeId) {
  const at = beforeId == null ? -1 : ids.indexOf(beforeId)
  return at < 0 ? [...ids, ...songs] : [...ids.slice(0, at), ...songs, ...ids.slice(at)]
}

/** Adds songs from another list. The ones already here stay where they are. */
export function addSongs(ids, songs, beforeId = null) {
  const added = [...new Set(songs)].filter((id) => !ids.includes(id))
  return { ids: insertBefore(ids, added, beforeId), added }
}

export function removeSongs(ids, songs) {
  const gone = new Set(songs)
  return ids.filter((id) => !gone.has(id))
}

/** Moves songs inside their own list, keeping their order. */
export function reorderSongs(ids, songs, beforeId = null) {
  const moving = new Set(songs)
  // Dropped onto a song that moves too: use the next one that stays.
  let anchor = beforeId
  while (anchor != null && moving.has(anchor)) anchor = ids[ids.indexOf(anchor) + 1] ?? null
  return insertBefore(removeSongs(ids, songs), ids.filter((id) => moving.has(id)), anchor)
}

/** One step up (-1) or down (1) in the list as it is shown. */
export function stepSongs(ids, shown, songs, direction) {
  const moving = new Set(songs)
  const places = shown.flatMap((id, at) => (moving.has(id) ? [at] : []))
  if (!places.length) return ids
  if (direction < 0) return places[0] === 0 ? ids : reorderSongs(ids, songs, shown[places[0] - 1])
  const last = places[places.length - 1]
  if (last === shown.length - 1) return ids
  const after = shown[last + 1]
  return reorderSongs(ids, songs, ids[ids.indexOf(after) + 1] ?? null)
}

/** The new selection after a click. Ctrl adds or removes one song, Shift selects everything between. */
export function clickSelection(shown, selected, id, { toggle = false, range = false, from = null } = {}) {
  if (range && shown.includes(from)) {
    const [start, end] = [shown.indexOf(from), shown.indexOf(id)].sort((a, b) => a - b)
    return new Set([...selected, ...shown.slice(start, end + 1)])
  }
  if (!toggle) return new Set([id])
  const next = new Set(selected)
  if (!next.delete(id)) next.add(id)
  return next
}

export const sameOrder = (a, b) => a.length === b.length && a.every((id, at) => id === b[at])
