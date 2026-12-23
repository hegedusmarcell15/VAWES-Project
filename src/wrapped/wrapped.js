// The rules behind Wrapped: what we may say about a year of listening. No React and no DOM here.

export const NEEDED_PLAYS = 10
export const NEEDED_SECONDS = 30 * 60

const sum = (list) => list.reduce((total, value) => total + value, 0)
const count = (value) => (Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0)
const counts = (list, length) => Array.from({ length }, (_, index) => count(list?.[index]))

/** The API answer with every field in place, so the screens never meet undefined. */
export function cleanWrapped(data, year) {
  return {
    year: count(data?.year) || year,
    years: [...new Set((data?.years ?? []).map(count).filter(Boolean))].sort((a, b) => b - a),
    totalSeconds: count(data?.totalSeconds),
    playCount: count(data?.playCount),
    songCount: count(data?.songCount),
    artistCount: count(data?.artistCount),
    topSongs: Array.isArray(data?.topSongs) ? data.topSongs : [],
    topArtists: Array.isArray(data?.topArtists) ? data.topArtists.filter((artist) => artist?.name) : [],
    hours: counts(data?.hours, 24),
    months: counts(data?.months, 12),
    topDay: data?.topDay?.date ? data.topDay : null,
    longestStreakDays: count(data?.longestStreakDays),
    firstPlay: data?.firstPlay?.songId != null ? data.firstPlay : null,
  }
}

export const hasEnough = (data) => data.playCount >= NEEDED_PLAYS && data.totalSeconds >= NEEDED_SECONDS

/** The year to open first. In January that is the year that just ended. */
export function defaultYear(now = new Date()) {
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear()
}

export function yearFromUrl(value, now = new Date()) {
  const year = /^\d{4}$/.test(value ?? '') ? Number(value) : 0
  return year >= 2000 && year <= now.getFullYear() ? year : defaultYear(now)
}

export function splitTime(seconds) {
  const minutes = Math.floor(count(seconds) / 60)
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60, allMinutes: minutes }
}

/**
 * Something familiar that takes as long. Always rounded down, so it is never an exaggeration.
 * days: whole days without a break; matches: 90 minute football matches; pasta: 10 minute pots.
 */
export function compareTime(seconds) {
  const minutes = splitTime(seconds).allMinutes
  if (minutes >= 2 * 24 * 60) return { kind: 'days', amount: Math.floor(minutes / (24 * 60)) }
  if (minutes >= 2 * 90) return { kind: 'matches', amount: Math.floor(minutes / 90) }
  return { kind: 'pasta', amount: Math.floor(minutes / 10) }
}

/** Columns for `amount` dots so that they fill a box `ratio` times wider than tall without spilling out. */
export function dotColumns(amount, ratio = 1.6) {
  let columns = 5
  while (Math.ceil(amount / columns) > columns / ratio) columns += 1
  return columns
}

/** 0..1 heights compared to the biggest value. */
export function chartHeights(values) {
  const max = Math.max(0, ...values)
  return values.map((value) => (max > 0 ? Math.max(0, value) / max : 0))
}

export function biggestIndex(values) {
  const max = Math.max(0, ...values)
  return max > 0 ? values.indexOf(max) : -1
}

/** SVG path of one hour on the 24 hour clock; midnight is at the top. */
export function hourWedge(hour, height, inner = 30, outer = 82) {
  const radius = inner + Math.max(0.03, height) * (outer - inner)
  const gap = 0.022
  const from = (hour / 24) * Math.PI * 2 + gap
  const to = ((hour + 1) / 24) * Math.PI * 2 - gap
  const point = (angle, distance) => `${(Math.sin(angle) * distance).toFixed(2)} ${(-Math.cos(angle) * distance).toFixed(2)}`
  return `M${point(from, inner)}L${point(from, radius)}A${radius.toFixed(2)} ${radius.toFixed(2)} 0 0 1 ${point(to, radius)}L${point(to, inner)}A${inner} ${inner} 0 0 0 ${point(from, inner)}Z`
}

// `needed` is the share of the listening that must fall in these hours. It is well above
// what the same number of hours would get if someone listened evenly all day long.
const DAY_PARTS = [
  { id: 'night', hours: [22, 23, 0, 1, 2, 3, 4], needed: 0.4 },
  { id: 'early', hours: [5, 6, 7], needed: 0.25 },
  { id: 'morning', hours: [8, 9, 10], needed: 0.25 },
  { id: 'lunch', hours: [11, 12, 13], needed: 0.25 },
  { id: 'afternoon', hours: [14, 15, 16], needed: 0.25 },
  { id: 'evening', hours: [17, 18, 19, 20, 21], needed: 0.4 },
]

/** When you listen: { id, hours, percent }. 'allday' if no part of the day stands out, null without data. */
export function dayType(hours) {
  const total = sum(hours)
  if (total <= 0) return null
  const parts = DAY_PARTS
    .map((part) => ({ ...part, share: sum(part.hours.map((hour) => hours[hour])) / total }))
    .filter((part) => part.share >= part.needed)
    .sort((a, b) => b.share - a.share)
  if (!parts.length) return { id: 'allday', hours: [], percent: 0 }
  return { id: parts[0].id, hours: parts[0].hours, percent: Math.round(parts[0].share * 100) }
}

/** What you listen to: 'explorer' (many songs, few repeats), 'loyal' (the same songs again and again) or 'balanced'. */
export function tasteType({ songCount, artistCount, playCount }) {
  if (!songCount) return null
  const playsPerSong = playCount / songCount
  if (songCount >= 20 && artistCount >= 8 && playsPerSong <= 2) return 'explorer'
  if (playsPerSong >= 5) return 'loyal'
  return 'balanced'
}

/** Server times without a time zone are UTC. */
export function parseServerTime(value) {
  if (!value) return null
  const text = String(value)
  const date = new Date(/(z|[+-]\d\d:?\d\d)$/i.test(text) ? text : `${text}Z`)
  return Number.isNaN(date.getTime()) ? null : date
}

/** '2026-05-01' as that day in local time; new Date(text) could land on the day before. */
export function parseDay(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '')
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null
}

/** The screens this year has enough data for, in order. Songs that left the catalog are skipped. */
export function buildSlides(data, songs, artists = []) {
  const songById = new Map(songs.map((song) => [String(song.id), song]))
  const topSongs = data.topSongs
    .filter((item) => songById.has(String(item?.songId)))
    .map((item) => ({ song: songById.get(String(item.songId)), plays: count(item.plays) }))
    .slice(0, 5)
  const topArtists = data.topArtists.slice(0, 5).map((item) => ({
    id: item.artistId,
    name: item.name,
    plays: count(item.plays),
    cover: artists.find((artist) => String(artist.id) === String(item.artistId))?.cover_url ?? null,
  }))
  const when = dayType(data.hours)
  const taste = tasteType(data)
  const firstSong = songById.get(String(data.firstPlay?.songId))
  const firstDate = parseServerTime(data.firstPlay?.playedAt)
  const activeMonths = data.months.filter((value) => value > 0).length

  const slides = [
    { id: 'opening' },
    { id: 'time', compare: compareTime(data.totalSeconds) },
    topSongs.length > 0 && { id: 'topSong', ...topSongs[0] },
    topSongs.length > 1 && { id: 'topSongs', items: topSongs },
    topArtists.length > 0 && { id: 'topArtists', items: topArtists },
    when && { id: 'type', when, taste },
    activeMonths > 0 && { id: 'months' },
    firstSong && firstDate && { id: 'first', song: firstSong, date: firstDate },
    { id: 'share', topSongs, topArtists, when },
  ]
  return slides.filter(Boolean)
}

/** Cuts text with … until it fits. `measure(text)` gives its width. */
export function fitText(text, maxWidth, measure) {
  if (measure(text) <= maxWidth) return text
  const letters = Array.from(text)
  while (letters.length && measure(`${letters.join('').trimEnd()}…`) > maxWidth) letters.pop()
  return `${letters.join('').trimEnd()}…`
}
