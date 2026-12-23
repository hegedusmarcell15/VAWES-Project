// Finding a song by a line you remember. No DOM, no React.
import { parseSyncedLyrics } from '../api/lyrics.js'
import { norm } from '../catalogUtils.js'

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u
// "don't" and "dont" are the same word.
const clean = (value) => norm(String(value ?? '').replace(/['’‘`´]/g, ''))
const wordsOf = (value) => clean(value).split(' ').filter(Boolean)

/** True when the text is long enough to be a line from a song. */
export function isLyricQuery(text) {
  if (CJK.test(text)) return clean(text).replace(/ /g, '').length >= 4
  return wordsOf(text).length >= 3
}

const prepared = new WeakMap() // lyrics -> their lines, so typing doesn't read them again
function linesOf(lyrics) {
  if (!prepared.has(lyrics)) {
    const synced = parseSyncedLyrics(lyrics.syncedLyrics)
    const lines = synced.length
      ? synced.map((line) => ({ text: line.text.trim(), time: line.time }))
      : String(lyrics.plainLyrics ?? '').split(/\r?\n/).map((text) => ({ text: text.trim(), time: null }))
    prepared.set(lyrics, lines.map((line) => ({ ...line, clean: clean(line.text) })).filter((line) => line.clean))
  }
  return prepared.get(lyrics)
}

/** The best matching place: { text, time, exact } or null. `time` is null when the lyrics have no timing. */
export function findLyricLine(lyrics, query) {
  const wanted = clean(query)
  if (!lyrics || !wanted) return null
  const lines = linesOf(lyrics)
  // Words match from their beginning, so the last one may be half typed. Chinese has no spaces between words.
  const has = (text, part) => (CJK.test(part) ? text.includes(part) : ` ${text}`.includes(` ${part}`))
  const one = (line, exact) => ({ text: line.text, time: line.time, exact })
  const two = (index, exact) => ({ text: `${lines[index].text} / ${lines[index + 1].text}`, time: lines[index].time, exact })
  const both = (index) => `${lines[index].clean} ${lines[index + 1].clean}`

  const phrase = lines.find((line) => has(line.clean, wanted))
  if (phrase) return one(phrase, true)
  for (let i = 0; i + 1 < lines.length; i += 1) {
    if (has(both(i), wanted)) return two(i, true)
  }

  // Not word for word: all the words in one line, or most words of a longer text in two lines.
  const words = [...new Set(wanted.split(' '))]
  if (words.length < 3) return null
  const share = (text) => words.filter((word) => has(text, word)).length / words.length
  const loose = lines.find((line) => share(line.clean) === 1)
  if (loose) return one(loose, false)
  if (words.length < 5) return null
  for (let i = 0; i < lines.length; i += 1) {
    if (share(lines[i].clean) >= 0.8) return one(lines[i], false)
    if (i + 1 < lines.length && share(both(i)) >= 0.8) return two(i, false)
  }
  return null
}

/** items: [{ song, lyrics }]. Word for word matches come first. */
export function searchLyrics(items, query, limit = 8) {
  const matches = items.flatMap(({ song, lyrics }) => {
    const line = findLyricLine(lyrics, query)
    return line ? [{ song, ...line }] : []
  })
  return [...matches.filter((match) => match.exact), ...matches.filter((match) => !match.exact)].slice(0, limit)
}

/** Splits a line for display: [{ text, hit }], where hits are the words you typed. */
export function highlightParts(text, query) {
  const at = text.toLowerCase().indexOf(query.trim().toLowerCase())
  if (CJK.test(query) && at >= 0) {
    const end = at + query.trim().length
    return [{ text: text.slice(0, at), hit: false }, { text: text.slice(at, end), hit: true }, { text: text.slice(end), hit: false }]
      .filter((part) => part.text)
  }
  const words = wordsOf(query)
  const last = words[words.length - 1]
  return text.split(/(\s+)/).filter(Boolean).map((part) => {
    const own = wordsOf(part)
    return { text: part, hit: own.length > 0 && own.every((word) => words.includes(word) || (last && word.startsWith(last))) }
  })
}
