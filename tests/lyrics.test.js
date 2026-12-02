import test from 'node:test'
import assert from 'node:assert/strict'
import { parseSyncedLyrics, primaryArtist } from '../src/api/lyrics.js'

test('parseSyncedLyrics reads timestamps and keeps lines ordered', () => {
  const lines = parseSyncedLyrics('[00:12.50]Second\n[00:03.00]First\n[00:20.00]Third')
  assert.deepEqual(lines.map((line) => line.text), ['First', 'Second', 'Third'])
  assert.deepEqual(lines.map((line) => line.time), [3, 12.5, 20])
})

test('parseSyncedLyrics expands multiple timestamps on one line', () => {
  const lines = parseSyncedLyrics('[00:10.00][00:30.00]Chorus')
  assert.equal(lines.length, 2)
  assert.deepEqual(lines.map((line) => line.time), [10, 30])
})

test('parseSyncedLyrics applies the LRC offset tag', () => {
  const lines = parseSyncedLyrics('[offset:500]\n[00:10.00]Late')
  assert.equal(lines[0].time, 9.5)
})

test('parseSyncedLyrics skips metadata tags and blank lines', () => {
  const lines = parseSyncedLyrics('[ar:Beton.Hofi]\n[ti:TANDEM]\n\n[00:05.00]Line')
  assert.equal(lines.length, 1)
  assert.equal(lines[0].text, 'Line')
})

test('parseSyncedLyrics preserves enhanced word timestamps', () => {
  const lines = parseSyncedLyrics('[00:05.00]<00:05.00>Hello <00:05.60>world')
  assert.equal(lines[0].text, 'Hello world')
  assert.deepEqual(lines[0].words, [
    { text: 'Hello ', time: 5 },
    { text: 'world', time: 5.6 },
  ])
})

test('parseSyncedLyrics tolerates 1-3 fraction digits', () => {
  const lines = parseSyncedLyrics('[01:02.5]A\n[01:03.25]B\n[01:04.125]C')
  assert.deepEqual(lines.map((line) => line.time), [62.5, 63.25, 64.125])
})

test('parseSyncedLyrics returns an empty list for plain text', () => {
  assert.deepEqual(parseSyncedLyrics('no timestamps here'), [])
  assert.deepEqual(parseSyncedLyrics(null), [])
})

test('primaryArtist strips featured credits', () => {
  assert.equal(primaryArtist('Beton.Hofi, ANUBII$'), 'Beton.Hofi')
  assert.equal(primaryArtist('Dzsúdló & DESH'), 'Dzsúdló')
  assert.equal(primaryArtist('KHAARO feat. Beton.Hofi'), 'KHAARO')
  assert.equal(primaryArtist('Charli XCX'), 'Charli XCX')
  assert.equal(primaryArtist(''), '')
})
