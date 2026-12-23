import assert from 'node:assert/strict'
import test from 'node:test'
import { inVisibleOrder, rangeBetween, selectClick, toggleId } from '../src/menu/selection.js'
import { songChange, undoSongChange } from '../src/menu/playlistChanges.js'

const visible = ['a', 'b', 'c', 'd', 'e']

test('Ctrl+click adds a song and takes it off again', () => {
  assert.deepEqual(toggleId(['a'], 'b'), ['a', 'b'])
  assert.deepEqual(toggleId(['a', 'b'], 'a'), ['b'])
  assert.deepEqual(selectClick({ ids: ['a'], anchor: 'a' }, visible, 'c', { ctrl: true }), { ids: ['a', 'c'], anchor: 'c' })
})

test('Shift+click selects a range in both directions', () => {
  assert.deepEqual(rangeBetween(visible, 'b', 'd'), ['b', 'c', 'd'])
  assert.deepEqual(rangeBetween(visible, 'd', 'b'), ['b', 'c', 'd'])
  assert.deepEqual(rangeBetween(visible, null, 'c'), ['c'])
  assert.deepEqual(rangeBetween(visible, 'gone', 'c'), ['c'])
  assert.deepEqual(rangeBetween(visible, 'a', 'gone'), [])
})

test('a second Shift+click measures from the same first song', () => {
  const first = selectClick({ ids: ['b'], anchor: 'b' }, visible, 'd', { shift: true })
  assert.deepEqual(first, { ids: ['b', 'c', 'd'], anchor: 'b' })
  assert.deepEqual(selectClick(first, visible, 'a', { shift: true }), { ids: ['a', 'b'], anchor: 'b' })
})

test('Ctrl+Shift+click keeps the songs selected before', () => {
  const next = selectClick({ ids: ['a', 'c'], anchor: 'c' }, visible, 'd', { shift: true, ctrl: true })
  assert.deepEqual(next.ids, ['a', 'c', 'd'])
})

test('selected songs are used in the order on screen', () => {
  assert.deepEqual(inVisibleOrder(['d', 'hidden', 'a'], visible), ['a', 'd', 'hidden'])
})

test('a change knows what was added, removed and moved', () => {
  assert.deepEqual(songChange([1, 2, 3], ['1', '3', '4']), { added: ['4'], removed: ['2'], moved: false })
  assert.equal(songChange([1, 2, 3], [3, 1, 2]).moved, true)
})

test('undoing gives the old list back when nobody else touched it', () => {
  for (const [before, after] of [
    [['a', 'b', 'c'], ['a', 'c']],
    [['a', 'b', 'c'], []],
    [['a', 'b', 'c'], ['b', 'c']],
    [['a', 'b'], ['a', 'b', 'c', 'd']],
    [['a', 'b', 'c'], ['c', 'a', 'b']],
    [['a', 'b', 'c', 'd'], ['d', 'x', 'b', 'a']],
  ]) assert.deepEqual(undoSongChange(after, before, after), before)
})

test('undoing an add keeps the songs somebody else added', () => {
  assert.deepEqual(undoSongChange(['a', 'mine', 'theirs'], ['a'], ['a', 'mine']), ['a', 'theirs'])
})

test('undoing a remove puts back only those songs', () => {
  // Somebody removed "a" and added "theirs" after "b" was removed.
  assert.deepEqual(undoSongChange(['c', 'theirs'], ['a', 'b', 'c'], ['a', 'c']), ['b', 'c', 'theirs'])
  assert.deepEqual(undoSongChange(['a', 'b', 'c'], ['a', 'b', 'c'], ['a', 'c']), ['a', 'b', 'c'])
})

test('undoing a reorder leaves a newer order alone', () => {
  assert.deepEqual(undoSongChange(['c', 'a', 'theirs', 'b'], ['a', 'b', 'c'], ['c', 'a', 'b']), ['a', 'b', 'theirs', 'c'])
  assert.deepEqual(undoSongChange(['b', 'c', 'a'], ['a', 'b', 'c'], ['c', 'a', 'b']), ['b', 'c', 'a'])
})
