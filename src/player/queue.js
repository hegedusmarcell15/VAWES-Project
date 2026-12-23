import { shuffleSongs } from '../catalogUtils.js'

// The order songs play in. The queue on screen is always the real order, also with shuffle on.

export const sameSong = (a, b) => a != null && b != null && String(a.id) === String(b.id)

/** Shuffled queue: what you already heard, the current song, then every other song once. */
export function shuffleQueue(current, songs, heardIds = []) {
  const heard = new Set(heardIds.map(String))
  const others = songs.filter((song) => !sameSong(song, current))
  return [
    ...others.filter((song) => heard.has(String(song.id))),
    ...(current ? [current] : []),
    ...shuffleSongs(others.filter((song) => !heard.has(String(song.id)))),
  ]
}

/** Back to the normal order. Songs you added while shuffling stay right after the current one. */
export function unshuffleQueue(current, original, queue) {
  const inQueue = new Set(queue.map((song) => String(song.id)))
  const inOriginal = new Set(original.map((song) => String(song.id)))
  const kept = original.filter((song) => inQueue.has(String(song.id)))
  const added = queue.filter((song) => !inOriginal.has(String(song.id)) && !sameSong(song, current))
  const at = kept.findIndex((song) => sameSong(song, current))
  if (at < 0) return [...(current ? [current] : []), ...added, ...kept]
  return [...kept.slice(0, at + 1), ...added, ...kept.slice(at + 1)]
}

/** A new shuffled round for "repeat all". It never starts with the song that just ended. */
export function nextRound(current, songs) {
  const round = shuffleSongs(songs)
  if (round.length > 1 && sameSong(round[0], current)) round.push(round.shift())
  return round
}

/** The queue with some songs moved right after the current one. */
export function insertNext(queue, current, songs) {
  const moving = new Set(songs.map((song) => String(song.id)))
  const rest = queue.filter((song) => sameSong(song, current) || !moving.has(String(song.id)))
  const at = rest.findIndex((song) => sameSong(song, current))
  const added = songs.filter((song) => !sameSong(song, current))
  return at < 0 ? [...rest, ...added] : [...rest.slice(0, at + 1), ...added, ...rest.slice(at + 1)]
}

/** The songs that play after the current one. */
export function upcomingOf(queue, current) {
  return queue.slice(queue.findIndex((song) => sameSong(song, current)) + 1)
}
