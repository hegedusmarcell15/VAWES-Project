import test from 'node:test'
import assert from 'node:assert/strict'
import { pickSimilar } from '../src/player/similar.js'
import { EQ_PRESETS, normalizeEq, presetFor } from '../src/player/eq.js'

const song = (id, artist_id, album_id) => ({ id, artist_id, album_id, title: id })
const songs = [
  song('a1', 'art-a', 'alb-1'),
  song('a2', 'art-a', 'alb-1'),
  song('a3', 'art-a', 'alb-2'),
  song('b1', 'art-b', 'alb-1'),
  song('c1', 'art-c', 'alb-3'),
  song('d1', 'art-d', 'alb-4'),
]
const playlists = [{ id: 'p', song_ids: ['a1', 'c1'] }]

test('pickSimilar ranks same artist, then album, then shared playlist, then the rest', () => {
  const picks = pickSimilar(songs[0], songs, playlists, { random: () => 0 }).map((s) => s.id)
  assert.deepEqual(picks.slice(0, 2).sort(), ['a2', 'a3'])
  assert.equal(picks[2], 'b1')
  assert.equal(picks[3], 'c1')
  assert.equal(picks[4], 'd1')
  assert.ok(!picks.includes('a1'), 'never repeats the seed song')
})

test('pickSimilar skips excluded songs and respects the limit', () => {
  const picks = pickSimilar(songs[0], songs, playlists, { exclude: ['a2', 'b1'], limit: 2, random: () => 0 }).map((s) => s.id)
  assert.deepEqual(picks, ['a3', 'c1'])
})

test('pickSimilar falls back to excluded songs rather than returning nothing', () => {
  const picks = pickSimilar(songs[0], songs, [], { exclude: songs.map((s) => s.id) })
  assert.ok(picks.length > 0)
  assert.ok(!picks.some((s) => s.id === 'a1'))
})

test('pickSimilar handles a missing seed or empty catalog', () => {
  assert.deepEqual(pickSimilar(null, [], []), [])
  assert.equal(pickSimilar(null, songs, []).length, songs.length)
})

test('normalizeEq clamps gains and fills missing bands', () => {
  assert.deepEqual(normalizeEq({ bass: 40, mid: 'x' }), { bass: 12, mid: 0, treble: 0 })
  assert.deepEqual(normalizeEq(null), { bass: 0, mid: 0, treble: 0 })
})

test('presetFor names a matching preset and calls anything else custom', () => {
  assert.equal(presetFor(EQ_PRESETS.bass), 'bass')
  assert.equal(presetFor({ bass: 0, mid: 0, treble: 0 }), 'flat')
  assert.equal(presetFor({ bass: 1, mid: 2, treble: 3 }), 'custom')
})
