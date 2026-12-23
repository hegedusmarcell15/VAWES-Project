// Filling the queue for a number of minutes. No DOM, no React.
import { shuffleSongs } from '../catalogUtils.js'
import { pickSimilar, whySimilar } from '../player/similar.js'

const NEAR = 480 // The last few minutes are filled with the songs that fit best.
const GOOD = 5 // Seconds that nobody notices.

/**
 * Seconds a song really takes: without the parts you cut, at your speed, minus the crossfade into the next one.
 * 0 when its length is unknown. `from` counts only what is left after that position.
 */
export function playSeconds(song, { trims = {}, speed = 1, crossfade = 0, duration = 0, from = 0 } = {}) {
  const length = Number(duration) || Number(song?.duration_sec) || 0
  if (!length) return 0
  const trim = trims[String(song.id)] ?? { start: 0, end: 0 }
  const position = Math.max(trim.start, from)
  const end = trim.end && trim.end < length && position < trim.end ? trim.end : length
  const blend = end > crossfade * 2 ? crossfade : 0
  return Math.max(0, end - position - blend) / (speed || 1)
}

/** Best first: songs you like mixed with songs like the current one, then the rest, then what you heard lately and artists you want less of. */
export function fillCandidates({ current, songs, playlists, favorites = [], recent = [], less = [], isHidden = () => false }) {
  const allowed = songs.filter((song) => !isHidden(song) && String(song.id) !== String(current?.id))
  const liked = new Set(favorites.map(String))
  const lately = new Set(recent.map(String))
  const lessOf = new Set(less.map(String))
  const groups = { liked: [], near: [], rest: [], lately: [], less: [] }
  pickSimilar(current, allowed, playlists, { less, limit: allowed.length }).forEach((song) => {
    const id = String(song.id)
    if (lessOf.has(String(song.artist_id))) groups.less.push(song)
    else if (lately.has(id)) groups.lately.push(song)
    else if (liked.has(id)) groups.liked.push(song)
    else if (whySimilar(current, song, playlists).kind !== 'mix') groups.near.push(song)
    else groups.rest.push(song)
  })
  const likedMixed = shuffleSongs(groups.liked)
  const mixed = []
  for (let i = 0; i < Math.max(likedMixed.length, groups.near.length); i += 1) {
    if (likedMixed[i]) mixed.push(likedMixed[i])
    if (groups.near[i]) mixed.push(groups.near[i])
  }
  return [...mixed, ...groups.rest, ...groups.lately, ...groups.less]
}

/**
 * Picks songs that together last as close to `target` seconds as possible, preferring the first candidates.
 * Returns { songs, seconds }. With too few songs it returns all that fit.
 */
export function pickForTime(candidates, target, secondsOf) {
  const seen = new Set()
  const pool = []
  candidates.forEach((song) => {
    const seconds = secondsOf(song)
    if (seen.has(String(song.id)) || !(seconds > 0)) return
    seen.add(String(song.id))
    pool.push({ song, seconds })
  })

  const picked = []
  const unused = []
  let left = Math.max(0, target)
  pool.forEach((item) => {
    if (left > NEAR && item.seconds <= left) {
      picked.push(item)
      left -= item.seconds
    } else unused.push(item)
  })

  // Try every one, two or three of the next songs and keep the closest.
  let best = []
  let bestMiss = left
  const consider = (items) => {
    const total = items.reduce((sum, item) => sum + item.seconds, 0)
    const miss = Math.abs(left - total)
    if (bestMiss > GOOD && miss < bestMiss) {
      best = items
      bestMiss = miss
    }
  }
  const [one, two, three] = [unused.slice(0, 400), unused.slice(0, 120), unused.slice(0, 40)]
  one.forEach((a) => consider([a]))
  two.forEach((a, i) => two.slice(i + 1).forEach((b) => consider([a, b])))
  three.forEach((a, i) => three.slice(i + 1).forEach((b, j) => three.slice(i + j + 2).forEach((c) => consider([a, b, c]))))

  // Many short songs: three may not be enough, so go on adding while it gets closer.
  const items = [...picked, ...best]
  const used = new Set(items)
  let total = items.reduce((sum, item) => sum + item.seconds, 0)
  unused.forEach((item) => {
    if (used.has(item) || Math.abs(target - total - item.seconds) >= Math.abs(target - total)) return
    items.push(item)
    total += item.seconds
  })
  return { songs: items.map((item) => item.song), seconds: total }
}
