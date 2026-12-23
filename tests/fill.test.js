import assert from 'node:assert/strict'
import test from 'node:test'
import { fillCandidates, pickForTime, playSeconds } from '../src/smart/fill.js'
import { checkTrim, formatTime, parseTime } from '../src/smart/trim.js'

const songs = Array.from({ length: 200 }, (_, i) => ({ id: i + 1, title: `Song ${i + 1}`, artist_id: i % 10, duration_sec: 150 + ((i * 37) % 170) }))
const seconds = (song) => song.duration_sec

test('the picked songs end within a few seconds of the wanted time', () => {
  for (const minutes of [5, 15, 30, 45, 60, 90, 237]) {
    const result = pickForTime(songs, minutes * 60, seconds)
    assert.ok(Math.abs(result.seconds - minutes * 60) <= 5, `${minutes} minutes missed by ${result.seconds - minutes * 60}`)
    assert.equal(new Set(result.songs.map((song) => song.id)).size, result.songs.length)
    assert.equal(result.seconds, result.songs.reduce((total, song) => total + song.duration_sec, 0))
  }
})

test('few songs: everything is used and it stops', () => {
  const result = pickForTime(songs.slice(0, 5), 90 * 60, seconds)
  assert.equal(result.songs.length, 5)
  assert.deepEqual(pickForTime([], 900, seconds), { songs: [], seconds: 0 })
})

test('nothing is added when the current song already fills the time', () => {
  assert.deepEqual(pickForTime(songs, -60, seconds).songs, [])
  assert.deepEqual(pickForTime(songs, 0, seconds).songs, [])
})

test('many very short songs still fill the time', () => {
  const short = Array.from({ length: 100 }, (_, i) => ({ id: i, duration_sec: 20 }))
  assert.equal(pickForTime(short, 600, seconds).seconds, 600)
})

test('duplicates and songs of unknown length are left out', () => {
  const result = pickForTime([songs[0], songs[0], { id: 'x' }], 3600, (song) => playSeconds(song))
  assert.deepEqual(result.songs, [songs[0]])
})

test('play time counts trims, speed, crossfade and the position', () => {
  const song = { id: 1, duration_sec: 200 }
  assert.equal(playSeconds(song), 200)
  assert.equal(playSeconds(song, { trims: { 1: { start: 20, end: 180 } } }), 160)
  assert.equal(playSeconds(song, { speed: 1.25 }), 160)
  assert.equal(playSeconds(song, { crossfade: 10 }), 190)
  assert.equal(playSeconds(song, { from: 150 }), 50)
  assert.equal(playSeconds(song, { trims: { 1: { start: 0, end: 100 } }, from: 150 }), 50)
  assert.equal(playSeconds({ id: 2 }), 0)
})

test('candidates: no current or hidden song, less wanted artists last', () => {
  const list = fillCandidates({ current: songs[0], songs, playlists: [], favorites: [5, 6], less: ['3'], isHidden: (song) => song.id === 6 })
  const ids = list.map((song) => song.id)
  assert.equal(new Set(ids).size, 198)
  assert.ok(!ids.includes(1) && !ids.includes(6))
  assert.equal(ids[0], 5)
  assert.ok(list.slice(-20).every((song) => song.artist_id === 3))
})

test('times are read and written the same way', () => {
  assert.equal(parseTime('1:23.5'), 83.5)
  assert.equal(parseTime('83,5'), 83.5)
  assert.equal(parseTime(''), 0)
  for (const wrong of ['1:75', 'abc', '-3', '1:2:3']) assert.equal(parseTime(wrong), null)
  for (const value of [0, 9.9, 59.9, 60, 83.5, 599.96]) assert.equal(parseTime(formatTime(value)), Math.round(value * 10) / 10)
})

test('a trim leaves at least ten seconds', () => {
  assert.deepEqual(checkTrim({ start: 12, end: 0, duration: 200 }), { trim: { start: 12, end: 0 } })
  assert.deepEqual(checkTrim({ start: 0, end: 200, duration: 200 }), { trim: null })
  assert.deepEqual(checkTrim({ start: 0, end: 0, duration: 5 }), { trim: null })
  assert.equal(checkTrim({ start: 195, end: 0, duration: 200 }).error, 'short')
  assert.equal(checkTrim({ start: 50, end: 55, duration: 0 }).error, 'short')
  assert.equal(checkTrim({ start: 300, end: 0, duration: 200 }).error, 'late')
  assert.deepEqual(checkTrim({ start: 30, end: 0, duration: 0 }), { trim: { start: 30, end: 0 } })
})
