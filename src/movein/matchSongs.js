// Finds the songs of an imported list in the VAWES catalog.
// 'found'   = surely the same song. A song is never swapped for a different one silently:
// 'maybe'   = the title fits but the artist, version or length differs; the user decides.
// 'missing' = not in the catalog.

// Bigger differences usually mean another version of the song.
const LENGTH_GAP_SEC = 30

const LETTERS = { ß: 'ss', ø: 'o', ł: 'l', đ: 'd', æ: 'ae', œ: 'oe', ı: 'i' }

/** Text without accents, uppercase, apostrophes and symbols. */
export function plain(value) {
  const text = String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[ßøłđæœı]/g, (letter) => LETTERS[letter])
    .replace(/['’‘`´]/g, '')
    .replace(/[&+]/g, ' and ')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim()
  // A title like "???" has only symbols, so those have to count.
  return text || String(value ?? '').trim().toLowerCase()
}

// Notes on a title that don't make it a different recording.
const SAME_SONG = [
  /^(\d{4}\s+)?(digital(ly)?\s+)?re-?master(ed)?(\s+(version|edition|track))?(\s+(in\s+)?\d{4})?$/i,
  /^(album|original|explicit)(\s+(version|mix))?$/i,
  /^bonus track$/i,
]
const FEAT = /^(?:feat\.?|ft\.?|featuring)\s+(.+)$/i
const isSameSongNote = (note) => SAME_SONG.some((pattern) => pattern.test(note.trim()))

/**
 * key: the title without "(feat. X)" and "- Remastered 2011".
 * loose: also without every other note, like "(Live)" or "- Radio Edit".
 */
export function titleKeys(title) {
  let feat = ''
  let text = String(title ?? '').replace(/[([]([^()[\]]*)[)\]]/g, (whole, note) => {
    const guest = FEAT.exec(note.trim())
    if (guest) feat = guest[1]
    return guest || isSameSongNote(note) ? ' ' : whole
  })
  for (;;) {
    const dash = text.search(/\s[-–—]\s(?!.*\s[-–—]\s)/)
    if (dash < 1) break
    const note = text.slice(dash + 3).trim()
    const guest = FEAT.exec(note)
    if (!guest && !isSameSongNote(note)) break
    if (guest) feat = guest[1]
    text = text.slice(0, dash)
  }
  const guest = /\s(?:feat\.|ft\.|featuring)\s+(.+)$/i.exec(text)
  if (guest && text.slice(0, guest.index).trim()) {
    feat = guest[1]
    text = text.slice(0, guest.index)
  }
  if (!text.trim()) text = String(title ?? '')
  const short = text.replace(/[([][^()[\]]*[)\]]/g, ' ').replace(/\s[-–—]\s.*$/, ' ')
  const key = plain(text)
  return { key, loose: short.trim() ? plain(short) : key, feat: feat ? artistKeys(feat).parts : [] }
}

/** full: the whole name. parts: each artist on their own, the main one first. */
export function artistKeys(artist) {
  const name = (value) => plain(value).replace(/^the (?=.)/, '')
  const parts = String(artist ?? '')
    .split(/\s*[,;&/]\s*|\s+(?:feat\.?|ft\.?|featuring|x)\s+/i)
    .map(name)
    .filter(Boolean)
  return { full: name(artist), parts: [...new Set(parts)] }
}

/** One letter wrong, missing, extra or swapped. Only for names long enough to be sure it's a typo. */
export function isTypo(a, b) {
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 4) return false
  let start = 0
  while (start < a.length && a[start] === b[start]) start += 1
  let end = 0
  while (end < Math.min(a.length, b.length) - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1
  const left = a.slice(start, a.length - end)
  const right = b.slice(start, b.length - end)
  return Math.max(left.length, right.length) <= 1
    || (left.length === 2 && right.length === 2 && left[0] === right[1] && left[1] === right[0])
}

/** 'same', 'close' (shares an artist, or a small spelling difference) or 'different'. */
export function compareArtists(a, b) {
  if (!a.full || !b.full) return 'close'
  if (a.full === b.full || a.parts[0] === b.parts[0]) return 'same'
  const shared = a.parts.filter((part) => b.parts.includes(part))
  if (shared.length === a.parts.length && shared.length === b.parts.length) return 'same'
  if (shared.length) return 'close'
  if (isTypo(a.full, b.full) || a.parts.some((one) => b.parts.some((two) => isTypo(one, two)))) return 'close'
  // "Nova" and "Nova Official"
  const contains = (long, short) => short.length >= 4 && ` ${long} `.includes(` ${short} `)
  return contains(a.full, b.full) || contains(b.full, a.full) ? 'close' : 'different'
}

const addTo = (map, key, value) => {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}

/** Prepares the catalog once, so each song is found without going through all of them. */
export function buildIndex(songs) {
  const index = { byId: new Map(), byTitle: new Map(), byLoose: new Map() }
  for (const song of songs) {
    const title = titleKeys(song.title)
    const entry = { song, title, artist: artistKeys(song.artist), album: plain(song.album) }
    index.byId.set(String(song.id), entry)
    addTo(index.byTitle, title.key, entry)
    addTo(index.byLoose, title.loose, entry)
  }
  return index
}

const lengthGap = (row, song) => (row.durationSec && song.duration_sec ? Math.abs(row.durationSec - song.duration_sec) : 0)

/** One imported row -> { status, song, options }. `options` are the possible matches, best first. */
export function matchRow(index, row) {
  const title = titleKeys(row.title)
  const own = row.id && index.byId.get(String(row.id))
  if (own && own.title.key === title.key) return { status: 'found', song: own.song, options: [] }

  const artist = artistKeys(row.artist)
  const album = plain(row.album)
  const candidates = (index.byLoose.get(title.loose) ?? [])
    .concat((index.byTitle.get(title.key) ?? []).filter((entry) => entry.title.loose !== title.loose))
    .map((entry) => {
      const artists = compareArtists(artist, entry.artist)
      const otherGuest = title.feat.length > 0 && entry.title.feat.length > 0
        && !title.feat.some((name) => entry.title.feat.includes(name))
      const sameTitle = entry.title.key === title.key
      return {
        song: entry.song,
        artists,
        sure: sameTitle && artists === 'same' && !otherGuest && lengthGap(row, entry.song) <= LENGTH_GAP_SEC,
        // Smaller is better.
        rank: (sameTitle ? 0 : 100) + (artists === 'same' ? 0 : 50)
          + (row.title.trim() === String(entry.song.title).trim() ? 0 : 10)
          + (album && album === entry.album ? 0 : 5)
          + Math.min(lengthGap(row, entry.song), 30) / 10,
      }
    })
    .filter((candidate) => candidate.artists !== 'different')
    .sort((a, b) => b.sure - a.sure || a.rank - b.rank)

  if (candidates[0]?.sure) return { status: 'found', song: candidates[0].song, options: [] }
  const options = candidates.slice(0, 3).map((candidate) => candidate.song)
  return { status: options.length ? 'maybe' : 'missing', song: null, options }
}

export const matchRows = (index, rows) => rows.map((row) => ({ row, ...matchRow(index, row) }))

/** The song ids to save, in the original order, each only once. `choices` = { rowNumber: songId } picked by the user. */
export function chosenIds(results, choices = {}) {
  const ids = results.map((result, at) => result.song?.id ?? choices[at]).filter((id) => id != null)
  return [...new Set(ids.map(String))]
}

/** The rows without a song, one per line. */
export function missingText(results, choices = {}) {
  return results
    .filter((result, at) => !result.song && choices[at] == null)
    .map(({ row }) => (row.artist ? `${row.title} - ${row.artist}` : row.title))
    .join('\n')
}
