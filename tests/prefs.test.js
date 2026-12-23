import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyPrefs, isHidden, normalizePrefs, toggleId } from '../src/prefs/listeningPrefs.js'
import { normalizeRemix } from '../src/remix/remix.js'

test('damaged or missing preferences become empty ones', () => {
  assert.deepEqual(normalizePrefs(null), emptyPrefs)
  assert.deepEqual(normalizePrefs({ blockedSongs: 'x', trims: { 1: { start: 9, end: 3 }, 2: null, 3: { start: 5 } } }).trims, { 3: { start: 5, end: 0 } })
})

test('blocked songs, blocked artists and hidden AI music are skipped', () => {
  const prefs = normalizePrefs({ blockedSongs: [1], blockedArtists: ['a'], hideAi: true })
  assert.equal(isHidden({ id: 1 }, prefs), true)
  assert.equal(isHidden({ id: 2, artist_id: 'a' }, prefs), true)
  assert.equal(isHidden({ id: 3, is_ai: true }, prefs), true)
  assert.equal(isHidden({ id: 4, artist_id: 'b' }, prefs), false)
  assert.equal(isHidden({ id: 3, is_ai: true }, emptyPrefs), false)
  assert.deepEqual(toggleId(toggleId([], 5), '5'), [])
})

test('remix settings stay inside their limits', () => {
  assert.equal(normalizeRemix(null), null)
  assert.deepEqual(normalizeRemix({ speed: 9, reverb: -1, bass: 'x' }), { speed: 1.5, pitch: true, reverb: 0, bass: 0, songId: null })
})
