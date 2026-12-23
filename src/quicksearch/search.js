import { norm } from '../catalogUtils.js'

// Finding and ranking for the quick search. No DOM, no React.
// An entry is { kind, name, extra, item }. `name` counts the most, `extra` is the artist, album or other words.

const LIMITS = { song: 8, artist: 3, album: 3, playlist: 3, page: 3 }
// Between two equally good matches, the kind people look for most comes first.
const KIND_BONUS = { artist: 4, song: 3, playlist: 2, album: 1, page: 0 }

/** Prepares entries once, so every key press only compares text. */
export function buildIndex(entries) {
  return entries.map((entry) => {
    const name = norm(entry.name)
    return { ...entry, search: { name, all: ` ${name} ${norm(entry.extra)}` } }
  })
}

/** How well an entry matches, 0 = not at all. `query` is already normalized. */
export function scoreEntry({ search: { name, all } }, query) {
  if (name === query) return 100
  if (name.startsWith(query)) return 80
  if (` ${name}`.includes(` ${query}`)) return 60
  const words = query.split(' ')
  if (words.every((word) => all.includes(` ${word}`))) {
    return words.some((word) => ` ${name}`.includes(` ${word}`)) ? 45 : 35
  }
  return name.includes(query) ? 20 : 0
}

/** True when two words differ by at most one wrong, missing, extra or swapped letter. */
export function oneTypo(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false
  let start = 0
  while (start < a.length && a[start] === b[start]) start += 1
  const [restA, restB] = [a.slice(start), b.slice(start)]
  if (restA.length !== restB.length) return restA.slice(1) === restB || restA === restB.slice(1)
  const swapped = restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2)
  return swapped || restA.slice(1) === restB.slice(1)
}

function matchesWithTypo({ search: { all } }, query) {
  const words = all.trim().split(' ')
  return query.split(' ').every((typed) => words.some((word) => (
    word.startsWith(typed)
    // Short words would match almost anything. The word can be longer than what was typed so far.
    || (typed.length >= 4 && [-1, 0, 1].some((extra) => oneTypo(typed, word.slice(0, typed.length + extra))))
  )))
}

/** The best matches, best first. Typos are only forgiven when nothing matches exactly. */
export function searchIndex(index, text) {
  const query = norm(text)
  if (!query) return []
  let found = index.map((entry) => ({ entry, score: scoreEntry(entry, query) })).filter(({ score }) => score > 0)
  if (!found.length) found = index.filter((entry) => matchesWithTypo(entry, query)).map((entry) => ({ entry, score: 1 }))

  const rank = ({ entry, score }) => score + KIND_BONUS[entry.kind]
  found.sort((a, b) => rank(b) - rank(a) || a.entry.search.name.length - b.entry.search.name.length)

  const taken = {}
  return found
    .filter(({ entry: { kind } }) => {
      taken[kind] = (taken[kind] ?? 0) + 1
      return taken[kind] <= LIMITS[kind]
    })
    .map(({ entry }) => entry)
}
