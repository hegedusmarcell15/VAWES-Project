// Lyrics client.
//
// LRCLib (https://lrclib.net) is free and needs no API key. Its /api/get
// endpoint only answers exact matches, which misses a lot of tracks (notably
// Hungarian releases with featured artists or slightly different titles), so
// we fall back to /api/search and pick the best candidate ourselves.
//
// Results are cached in localStorage for a month, including "not found", so
// opening the panel repeatedly never hammers the provider.

const LRCLIB = 'https://lrclib.net/api'
// v2: re-check everything once after the "prefer timed lyrics" change.
const CACHE_PREFIX = 'vawes-lyrics-v2:'
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 30
// Text-only and not-found results are re-checked sooner: someone may add timed lyrics to LRCLib.
const SHORT_TTL_MS = 1000 * 60 * 60 * 24 * 3

// Drop entries from the old cache format once, so they don't sit in storage forever.
try {
  if (typeof localStorage !== 'undefined') {
    Object.keys(localStorage).filter((key) => key.startsWith('vawes-lyrics:')).forEach((key) => localStorage.removeItem(key))
  }
} catch {
  // Storage may be unavailable; nothing to clean.
}
const REQUEST_TIMEOUT_MS = 7000

const normalizedCache = new Map()

function normalize(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

// "Beton.Hofi, ANUBII$" -> "Beton.Hofi"
export function primaryArtist(value) {
  const text = String(value ?? '').trim()
  if (!text) return ''
  return text
    .split(/\s*(?:,|;|&|\/|\bfeat\.?\b|\bft\.?\b|\bwith\b)\s*/i)[0]
    .split(/\s+[x×]\s+/i)[0]
    .trim()
}

function cacheKey(song) {
  return `${CACHE_PREFIX}${song?.id ?? ''}:${normalize(song?.artist)}:${normalize(song?.title)}`
}

function readCache(key) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const entry = JSON.parse(raw)
    if (!entry || typeof entry.savedAt !== 'number') return null
    const ttl = entry.value?.syncedLyrics ? CACHE_TTL_MS : SHORT_TTL_MS
    if (Date.now() - entry.savedAt > ttl) {
      localStorage.removeItem(key)
      return null
    }
    return { value: entry.value ?? null }
  } catch {
    return null
  }
}

function writeCache(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), value }))
  } catch {
    // Storage can be full or disabled; caching is best-effort.
  }
}

// After "too many requests" we stay quiet for as long as LRCLib asks.
let quietUntil = 0

/** The answer, or null when there is none. `trouble.failed` is set when LRCLib could not be asked properly. */
async function request(path, trouble) {
  if (Date.now() < quietUntil) {
    trouble.failed = true
    return null
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const response = await fetch(`${LRCLIB}${path}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    if (response.status === 429) {
      const seconds = Number(response.headers.get('Retry-After'))
      quietUntil = Date.now() + (seconds > 0 ? seconds : 60) * 1000
    }
    if (!response.ok) {
      if (response.status === 429 || response.status >= 500) trouble.failed = true
      return null
    }
    return await response.json()
  } catch {
    trouble.failed = true
    return null
  } finally {
    clearTimeout(timer)
  }
}

function usable(record) {
  return Boolean(record && (record.syncedLyrics || record.plainLyrics))
}

function scoreRecord(record, song) {
  let score = 0
  if (record.syncedLyrics) score += 60
  else if (record.plainLyrics) score += 10
  if (record.instrumental) score -= 10

  const title = normalize(record.trackName)
  const wantedTitle = normalize(song?.title)
  if (title && wantedTitle) {
    if (title === wantedTitle) score += 40
    else if (title.includes(wantedTitle) || wantedTitle.includes(title)) score += 20
  }

  const wantedArtist = normalize(primaryArtist(song?.artist))
  const artist = normalize(primaryArtist(record.artistName))
  if (wantedArtist && artist) {
    if (artist === wantedArtist) score += 30
    else if (artist.includes(wantedArtist) || wantedArtist.includes(artist)) score += 15
  }

  const album = normalize(record.albumName)
  const wantedAlbum = normalize(song?.album)
  if (album && wantedAlbum && album === wantedAlbum) score += 8

  if (Number.isFinite(record.duration) && Number.isFinite(song?.duration_sec)) {
    const diff = Math.abs(record.duration - song.duration_sec)
    if (diff <= 2) score += 12
    else if (diff <= 6) score += 6
  }
  return score
}

function bestMatch(records, song) {
  if (!Array.isArray(records) || !records.length) return null
  let best = null
  let bestScore = -Infinity
  for (const record of records) {
    if (!usable(record)) continue
    const score = scoreRecord(record, song)
    if (score > bestScore) {
      best = record
      bestScore = score
    }
  }
  return best
}

function toResult(record) {
  return {
    syncedLyrics: record.syncedLyrics || null,
    plainLyrics: record.plainLyrics || null,
    instrumental: Boolean(record.instrumental),
  }
}

/** Lyrics already on this device: undefined = never looked up, null = LRCLib has none. Never uses the network. */
export function savedLyrics(song) {
  const key = cacheKey(song)
  if (normalizedCache.has(key)) return normalizedCache.get(key)
  const cached = readCache(key)
  if (!cached) return undefined
  normalizedCache.set(key, cached.value)
  return cached.value
}

export async function fetchLyrics(song) {
  if (!song) return null
  const trouble = { failed: false }
  const key = cacheKey(song)
  if (normalizedCache.has(key)) return normalizedCache.get(key)
  const cached = readCache(key)
  if (cached) {
    normalizedCache.set(key, cached.value)
    return cached.value
  }

  const artist = primaryArtist(song.artist)
  const title = song.title
  const base = new URLSearchParams({ artist_name: artist, track_name: title })
  if (song.album) base.set('album_name', song.album)
  if (Number.isFinite(song.duration_sec) && song.duration_sec > 0) {
    base.set('duration', String(Math.round(song.duration_sec)))
  }

  // Exact match first; it is the cheapest and most accurate when it exists.
  let record = await request(`/get?${base.toString()}`, trouble)
  if (usable(record) && !record.syncedLyrics) {
    // The exact match is text only; another listing of the same song may have timings.
    const search = new URLSearchParams({ artist_name: artist, track_name: title })
    const better = bestMatch([record, ...((await request(`/search?${search.toString()}`, trouble)) ?? [])], song)
    if (better?.syncedLyrics && scoreRecord(better, song) >= 60 + 40) record = better
  }
  if (!usable(record)) {
    // Search without the album/duration constraint (many uploads have those
    // slightly wrong), then fall back to a free-text query.
    const search = new URLSearchParams({ artist_name: artist, track_name: title })
    record = bestMatch(await request(`/search?${search.toString()}`, trouble), song)
    if (!usable(record) && artist) {
      const free = new URLSearchParams({ q: `${artist} ${title}` })
      record = bestMatch(await request(`/search?${free.toString()}`, trouble), song)
    }
  }

  const result = usable(record) ? toResult(record) : null
  // "Could not ask" is not "has no lyrics", so it must not be remembered as that.
  if (!result && trouble.failed) return null
  writeCache(key, result)
  normalizedCache.set(key, result)
  return result
}

// ---------------------------------------------------------------------------
// LRC parsing
// ---------------------------------------------------------------------------

const LINE_TAG = /^\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/
const WORD_TAG = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g
const OFFSET_TAG = /^\[offset:\s*([+-]?\d+)\s*\]$/i

function tagSeconds(match) {
  const fraction = (match[3] ?? '').padEnd(3, '0').slice(0, 3)
  return Number(match[1]) * 60 + Number(match[2]) + Number(fraction) / 1000
}

function splitWords(text) {
  return (text.match(/\S+\s*/g) ?? (text ? [text] : [])).map((word) => ({
    text: word,
    time: null,
  }))
}

function parseWords(text) {
  const chunks = []
  let pending = null
  let lastIndex = 0
  let hasTags = false
  WORD_TAG.lastIndex = 0
  let match
  while ((match = WORD_TAG.exec(text))) {
    hasTags = true
    const before = text.slice(lastIndex, match.index)
    if (before) {
      chunks.push({ text: before, time: pending })
      pending = null
    }
    pending = tagSeconds(match)
    lastIndex = WORD_TAG.lastIndex
  }
  const tail = text.slice(lastIndex)
  if (tail) chunks.push({ text: tail, time: pending })
  if (!hasTags) return { text, words: null }

  const cleaned = chunks.map((chunk) => chunk.text).join('')
  const words = []
  for (const chunk of chunks) {
    for (const word of splitWords(chunk.text)) {
      words.push({ text: word.text, time: word.time ?? chunk.time ?? null })
    }
  }
  return { text: cleaned, words }
}

/**
 * Parse LRC into lines ordered by time.
 *
 * Supports multiple timestamps on one line, enhanced word timestamps
 * (`<mm:ss.xx>`), the `[offset:]` tag and any number of fraction digits.
 * Returns [{ time, text, words: [{ text, time }] | null }].
 */
export function parseSyncedLyrics(syncedLyrics) {
  if (!syncedLyrics) return []

  let offset = 0
  const entries = []

  for (const rawLine of String(syncedLyrics).split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue

    const offsetMatch = line.match(OFFSET_TAG)
    if (offsetMatch) {
      offset = Number(offsetMatch[1]) / 1000
      continue
    }

    const times = []
    let rest = line
    let match = rest.match(LINE_TAG)
    while (match) {
      times.push(tagSeconds(match))
      rest = rest.slice(match[0].length)
      match = rest.match(LINE_TAG)
    }
    if (!times.length) continue

    const { text, words } = parseWords(rest.trim())
    if (!text.trim()) continue

    for (const stamp of times) {
      entries.push({
        time: Math.max(0, stamp - offset),
        text: text.trimEnd(),
        words: words
          ? words.map((word) => ({
              text: word.text,
              time: word.time == null ? null : Math.max(0, word.time - offset),
            }))
          : null,
      })
    }
  }

  entries.sort((a, b) => a.time - b.time)
  return entries
}
