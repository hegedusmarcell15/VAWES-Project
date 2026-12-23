import assert from 'node:assert/strict'
import test from 'node:test'
import {
  biggestIndex, buildSlides, chartHeights, cleanWrapped, compareTime, dayType, defaultYear, dotColumns,
  fitText, hasEnough, hourWedge, parseDay, parseServerTime, splitTime, tasteType, yearFromUrl,
} from '../src/wrapped/wrapped.js'
import { contrast, inkOn, mainColour, slideColours, storyPalette } from '../src/wrapped/colours.js'
import { THEMES } from '../src/theme.js'

const hoursWith = (values) => Array.from({ length: 24 }, (_, hour) => values[hour] ?? 0)
const songs = [1, 2, 3].map((id) => ({ id, title: `Song ${id}`, artist: 'A' }))
const full = {
  year: 2026, years: [2025, 2026], totalSeconds: 90000, playCount: 300, songCount: 40, artistCount: 12,
  topSongs: [{ songId: '99', plays: 50 }, { songId: '2', plays: 40 }, { songId: 1, plays: 30 }],
  topArtists: [{ artistId: 'a', name: 'A', plays: 80 }],
  hours: hoursWith({ 23: 500, 12: 100 }), months: [0, 0, 300],
  topDay: { date: '2026-03-01', seconds: 500 }, longestStreakDays: 4,
  firstPlay: { songId: 3, playedAt: '2026-03-01T10:00:00' },
}
const ids = (slides) => slides.map((slide) => slide.id)

test('an empty or broken answer becomes safe zeros and is not enough for a story', () => {
  const data = cleanWrapped(null, 2026)
  assert.equal(data.year, 2026)
  assert.equal(data.hours.length, 24)
  assert.equal(data.months.length, 12)
  assert.equal(hasEnough(data), false)
  assert.deepEqual(ids(buildSlides(data, songs)), ['opening', 'time', 'share'])
})

test('both ten plays and thirty minutes are needed', () => {
  assert.equal(hasEnough({ playCount: 10, totalSeconds: 1800 }), true)
  assert.equal(hasEnough({ playCount: 9, totalSeconds: 9000 }), false)
  assert.equal(hasEnough({ playCount: 90, totalSeconds: 1799 }), false)
})

test('a full year has every screen, and deleted songs are skipped', () => {
  const data = cleanWrapped(full, 2026)
  const slides = buildSlides(data, songs, [{ id: 'a', cover_url: '/a.jpg' }])
  assert.deepEqual(ids(slides), ['opening', 'time', 'topSong', 'topSongs', 'topArtists', 'type', 'months', 'first', 'share'])
  assert.equal(slides[2].song.id, 2)
  assert.equal(slides[4].items[0].cover, '/a.jpg')
  assert.deepEqual(data.years, [2026, 2025])
})

test('screens without data are left out', () => {
  const data = cleanWrapped({ ...full, topSongs: [{ songId: 2, plays: 4 }], topArtists: [], hours: [], months: [], firstPlay: { songId: 99, playedAt: '2026-01-01' } }, 2026)
  assert.deepEqual(ids(buildSlides(data, songs)), ['opening', 'time', 'topSong', 'share'])
})

test('January opens the year that just ended; a strange address opens the default year', () => {
  assert.equal(defaultYear(new Date(2027, 0, 5)), 2026)
  assert.equal(defaultYear(new Date(2026, 11, 5)), 2026)
  const now = new Date(2026, 5, 1)
  assert.equal(yearFromUrl('2025', now), 2025)
  assert.equal(yearFromUrl('2099', now), 2026)
  assert.equal(yearFromUrl('abc', now), 2026)
  assert.equal(yearFromUrl(undefined, now), 2026)
})

test('time is split and compared without exaggerating', () => {
  assert.deepEqual(splitTime(3 * 3600 + 25 * 60 + 59), { hours: 3, minutes: 25, allMinutes: 205 })
  assert.deepEqual(compareTime(3 * 86400 - 60), { kind: 'days', amount: 2 })
  assert.deepEqual(compareTime(48 * 3600 - 60), { kind: 'matches', amount: 31 })
  assert.deepEqual(compareTime(3 * 3600), { kind: 'matches', amount: 2 })
  assert.deepEqual(compareTime(1800), { kind: 'pasta', amount: 3 })
})

test('the dots always fit their box', () => {
  for (const amount of [1, 2, 7, 31, 100, 366]) {
    const columns = dotColumns(amount, 1.6)
    assert.ok(Math.ceil(amount / columns) <= columns / 1.6)
  }
})

test('chart heights follow the biggest value', () => {
  assert.deepEqual(chartHeights([0, 5, 10]), [0, 0.5, 1])
  assert.deepEqual(chartHeights([0, 0]), [0, 0])
  assert.equal(biggestIndex([1, 9, 3]), 1)
  assert.equal(biggestIndex([0, 0]), -1)
  assert.doesNotMatch(hourWedge(0, 0) + hourWedge(23, 1), /NaN/)
})

test('listener type by hours is only claimed when the hours show it', () => {
  assert.equal(dayType(hoursWith({})), null)
  assert.equal(dayType(new Array(24).fill(60)).id, 'allday')
  assert.deepEqual([dayType(hoursWith({ 23: 3, 1: 3, 15: 4 })).id, dayType(hoursWith({ 23: 3, 1: 3, 15: 4 })).percent], ['night', 60])
  assert.equal(dayType(hoursWith({ 6: 5, 20: 5 })).id, 'early')
  assert.equal(dayType(hoursWith({ 9: 5, 10: 4, 20: 1 })).id, 'morning')
  assert.equal(dayType(hoursWith({ 12: 9, 20: 1 })).id, 'lunch')
  assert.equal(dayType(hoursWith({ 15: 9, 20: 1 })).id, 'afternoon')
  assert.equal(dayType(hoursWith({ 19: 9, 9: 1 })).id, 'evening')
})

test('explorer and loyal need real numbers behind them', () => {
  assert.equal(tasteType({ songCount: 100, artistCount: 30, playCount: 150 }), 'explorer')
  assert.equal(tasteType({ songCount: 10, artistCount: 5, playCount: 12 }), 'balanced')
  assert.equal(tasteType({ songCount: 10, artistCount: 5, playCount: 50 }), 'loyal')
  assert.equal(tasteType({ songCount: 0, artistCount: 0, playCount: 0 }), null)
})

test('dates keep their day', () => {
  assert.equal(parseDay('2026-05-01').getDate(), 1)
  assert.equal(parseDay('nope'), null)
  assert.equal(parseServerTime('2026-05-01T10:00:00').toISOString(), '2026-05-01T10:00:00.000Z')
  assert.equal(parseServerTime('2026-05-01T10:00:00+02:00').toISOString(), '2026-05-01T08:00:00.000Z')
  assert.equal(parseServerTime('x'), null)
})

test('long names are cut with an ellipsis, short ones stay', () => {
  const measure = (text) => Array.from(text).length
  assert.equal(fitText('Rövid', 10, measure), 'Rövid')
  assert.equal(fitText('Egy nagyon hosszú cím', 8, measure), 'Egy nag…')
  assert.equal(fitText('很长很长很长的歌名', 5, measure), '很长很长…')
})

test('the main colour of a cover is its strongest one', () => {
  const pixels = [[255, 255, 255], [250, 250, 250], [200, 20, 30], [210, 25, 30]].flatMap((rgb) => [...rgb, 255])
  const colour = mainColour(pixels)
  assert.ok(Number.parseInt(colour.slice(1, 3), 16) > 190)
  assert.equal(mainColour([90, 90, 90, 255, 10, 10, 10, 255]), null)
  assert.equal(mainColour([]), null)
})

test('text is readable on every screen of every theme', () => {
  for (const theme of Object.values(THEMES)) {
    const { violet, cyan, pink, orange, blue } = theme.palette
    const palette = storyPalette([], [violet, cyan, pink, orange, blue])
    assert.ok(palette.length >= 2)
    for (let index = 0; index < 9; index += 1) {
      const colours = slideColours(palette, index)
      assert.ok(contrast(colours.background, colours.ink) >= 4.5)
      assert.ok(contrast(colours.pop, colours.popInk) >= 4.5)
    }
  }
  assert.equal(inkOn('#ffffff'), '#050505')
})

test('covers that look alike do not repeat the same colour', () => {
  assert.deepEqual(storyPalette(['#cc2030', '#cd2131', null, '#20c040'], ['#7c5cff', '#2dd4ff', '#ffffff']), ['#cc2030', '#20c040', '#7c5cff', '#2dd4ff'])
})
