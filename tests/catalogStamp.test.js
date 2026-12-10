import test from 'node:test'
import assert from 'node:assert/strict'
import { catalogStamp } from '../src/api/catalogStamp.js'

const songs = (total, id, at) => ({ items: [{ id, uploaded_at: at }], total })
const albums = (total) => ({ items: [], total })

test('the stamp stays the same while nothing new is released', () => {
  assert.equal(catalogStamp(songs(10, 'a', 't1'), albums(3)), catalogStamp(songs(10, 'a', 't1'), albums(3)))
})

test('a new song, a removed song or a new album changes the stamp', () => {
  const before = catalogStamp(songs(10, 'a', 't1'), albums(3))
  assert.notEqual(catalogStamp(songs(11, 'b', 't2'), albums(3)), before)
  assert.notEqual(catalogStamp(songs(9, 'a', 't1'), albums(3)), before)
  assert.notEqual(catalogStamp(songs(10, 'a', 't1'), albums(4)), before)
})

test('an empty or odd answer still gives a stamp', () => {
  assert.equal(typeof catalogStamp({ items: [], total: 0 }, null), 'string')
})
