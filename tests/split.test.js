import assert from 'node:assert/strict'
import test from 'node:test'
import { addSongs, clickSelection, removeSongs, reorderSongs, stepSongs } from '../src/split/splitUtils.js'

const list = ['a', 'b', 'c', 'd', 'e']

test('adding puts songs at the right place and never twice', () => {
  assert.deepEqual(addSongs(list, ['x', 'b', 'x', 'y'], 'c'), { ids: ['a', 'b', 'x', 'y', 'c', 'd', 'e'], added: ['x', 'y'] })
  assert.deepEqual(addSongs(list, ['x']).ids, ['a', 'b', 'c', 'd', 'e', 'x'])
  assert.deepEqual(addSongs(list, ['a']).added, [])
})

test('removing leaves the rest in order', () => {
  assert.deepEqual(removeSongs(list, ['b', 'zz', 'e']), ['a', 'c', 'd'])
})

test('reordering several songs, also onto one of themselves', () => {
  assert.deepEqual(reorderSongs(list, ['d', 'a'], 'c'), ['b', 'a', 'd', 'c', 'e'])
  assert.deepEqual(reorderSongs(list, ['a'], null), ['b', 'c', 'd', 'e', 'a'])
  assert.deepEqual(reorderSongs(list, ['b', 'c'], 'b'), list)
  assert.deepEqual(reorderSongs(list, ['d', 'e'], 'e'), list)
})

test('one step up or down, stopping at the ends and following the filter', () => {
  assert.deepEqual(stepSongs(list, list, ['b', 'c'], -1), ['b', 'c', 'a', 'd', 'e'])
  assert.deepEqual(stepSongs(list, list, ['b', 'c'], 1), ['a', 'd', 'b', 'c', 'e'])
  assert.deepEqual(stepSongs(list, list, ['a'], -1), list)
  assert.deepEqual(stepSongs(list, list, ['e'], 1), list)
  assert.deepEqual(stepSongs(list, ['a', 'd'], ['a'], 1), ['b', 'c', 'd', 'a', 'e'])
})

test('selecting with click, Ctrl and Shift', () => {
  const pick = (selected, id, options) => [...clickSelection(list, new Set(selected), id, options)]
  assert.deepEqual(pick(['a', 'b'], 'd'), ['d'])
  assert.deepEqual(pick(['a'], 'd', { toggle: true }), ['a', 'd'])
  assert.deepEqual(pick(['a', 'd'], 'd', { toggle: true }), ['a'])
  assert.deepEqual(pick(['d'], 'b', { range: true, from: 'd' }).sort(), ['b', 'c', 'd'])
  assert.deepEqual(pick([], 'b', { range: true, from: null }), ['b'])
})
