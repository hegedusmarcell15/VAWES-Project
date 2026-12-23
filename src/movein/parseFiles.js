// Reads playlist files from other services in the browser.
// The result is always [{ name, liked, rows: [{ title, artist, album, durationSec, id }] }].

/** Uppercase, lowercase, spaces and symbols in a column name don't matter: "Artist Name(s)" -> "artistnames". */
const columnKey = (name) => String(name ?? '').toLowerCase().replace(/[^a-z]/g, '')

const COLUMNS = {
  title: ['trackname', 'track', 'title', 'songname', 'song', 'name', 'tracktitle'],
  artist: ['artistnames', 'artistname', 'artist', 'artists', 'trackartist', 'trackartists'],
  album: ['albumname', 'album', 'albumtitle'],
  playlist: ['playlistname', 'playlist', 'playlisttitle'],
  duration: ['trackdurationms', 'durationms', 'trackduration', 'duration', 'length'],
}

/** The character between the columns: the one that is most common in the first line, outside quotes. */
function findSeparator(text) {
  const counts = { ',': 0, ';': 0, '\t': 0 }
  let quoted = false
  for (const char of text) {
    if (char === '"') quoted = !quoted
    else if (!quoted && char === '\n') break
    else if (!quoted && char in counts) counts[char] += 1
  }
  return Object.keys(counts).reduce((best, key) => (counts[key] > counts[best] ? key : best), ',')
}

/** Splits CSV text into rows of cells. Quoted cells may hold separators, new lines and "" for a quote. */
export function parseCsv(input) {
  let text = String(input ?? '').replace(/^\uFEFF/, '')
  let separator = ''
  // Excel sometimes writes the separator in an extra first line: sep=;
  const hint = /^"?sep=(.)"?\r?\n/i.exec(text)
  if (hint) {
    separator = hint[1]
    text = text.slice(hint[0].length)
  }
  separator = separator || findSeparator(text)

  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  const endCell = () => { row.push(cell); cell = '' }
  const endRow = () => {
    endCell()
    if (row.some((value) => value.trim())) rows.push(row)
    row = []
  }
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    if (quoted) {
      if (char !== '"') cell += char
      else if (text[i + 1] === '"') { cell += '"'; i += 1 } else quoted = false
    } else if (char === '"' && cell.trim() === '') {
      quoted = true
      cell = ''
    } else if (char === separator) endCell()
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1
      endRow()
    } else cell += char
  }
  if (cell || row.length) endRow()
  return rows
}

/** "215000" (milliseconds), "3:35" or "215" -> seconds. 0 means unknown. */
function readDuration(value, inMilliseconds) {
  const text = String(value ?? '').trim()
  if (/^\d+(:\d{1,2}){1,2}$/.test(text)) return text.split(':').reduce((total, part) => total * 60 + Number(part), 0)
  const number = Number(text)
  if (!text || !Number.isFinite(number) || number <= 0) return 0
  return Math.round(inMilliseconds || number > 10_000 ? number / 1000 : number)
}

/** "my_road-trip.csv" -> "my road-trip" */
export const nameFromFile = (filename) => String(filename ?? '')
  .replace(/\.[^.]+$/, '')
  .replace(/_+/g, ' ')
  .trim()

const clean = (value) => String(value ?? '').trim()

function fromCsv(text, filename) {
  const [header, ...lines] = parseCsv(text)
  if (!header) throw new Error('empty')
  const keys = header.map(columnKey)
  // The names are tried in order, so "Track Name" wins over a plain "Name".
  const find = (names) => {
    const found = names.find((name) => keys.includes(name))
    return found ? keys.indexOf(found) : -1
  }
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([name, names]) => [name, find(names)]))
  if (at.title < 0 || at.artist < 0) throw new Error('unknown')
  const inMilliseconds = keys[at.duration]?.endsWith('ms')

  const playlists = new Map()
  for (const line of lines) {
    const title = clean(line[at.title])
    if (!title) continue
    const name = clean(line[at.playlist]) || nameFromFile(filename)
    if (!playlists.has(name)) playlists.set(name, { name, liked: false, rows: [] })
    playlists.get(name).rows.push({
      title,
      artist: clean(line[at.artist]),
      album: clean(line[at.album]),
      durationSec: readDuration(line[at.duration], inMilliseconds),
      id: '',
    })
  }
  return [...playlists.values()]
}

function fromJson(text, filename) {
  let data
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('unknown')
  }
  const toRow = (title, artist, album, durationSec = 0, id = '') => ({
    title: clean(title), artist: clean(artist), album: clean(album), durationSec: Number(durationSec) || 0, id: clean(id),
  })
  const keepNamed = (rows) => rows.filter((row) => row.title)

  // Playlist1.json from the account data. Podcast episodes have no track.
  if (Array.isArray(data?.playlists)) {
    return data.playlists.map((playlist) => ({
      name: clean(playlist?.name) || nameFromFile(filename),
      liked: false,
      rows: keepNamed((Array.isArray(playlist?.items) ? playlist.items : [])
        .map((item) => toRow(item?.track?.trackName, item?.track?.artistName, item?.track?.albumName))),
    }))
  }
  // YourLibrary.json: the liked songs.
  if (Array.isArray(data?.tracks)) {
    return [{ name: '', liked: true, rows: keepNamed(data.tracks.map((item) => toRow(item?.track, item?.artist, item?.album))) }]
  }
  // A playlist exported from VAWES.
  if (Array.isArray(data?.songs)) {
    return [{
      name: clean(data.name) || nameFromFile(filename),
      liked: false,
      rows: keepNamed(data.songs.map((song) => toRow(song?.title, song?.artist, song?.album, song?.duration_sec, song?.id))),
    }]
  }
  throw new Error('unknown')
}

/** Reads one file. Throws an Error with the message 'zip', 'unknown' or 'empty'. */
export function parseMoveFile(text, filename) {
  const content = String(text ?? '')
  if (/\.zip$/i.test(filename) || content.startsWith('PK\u0003\u0004')) throw new Error('zip')
  if (!content.replace(/^\uFEFF/, '').trim()) throw new Error('empty')
  const isJson = /\.json$/i.test(filename) || /^\uFEFF?\s*[{[]/.test(content)
  const playlists = (isJson ? fromJson(content, filename) : fromCsv(content, filename)).filter((playlist) => playlist.rows.length)
  if (!playlists.length) throw new Error('empty')
  return playlists
}

/** File bytes to text. Excel on Hungarian Windows often saves CSV in windows-1250 instead of UTF-8. */
export function decodeText(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('windows-1250').decode(buffer)
  }
}
