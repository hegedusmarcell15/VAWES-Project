import test from 'node:test'
import assert from 'node:assert/strict'
import { orderSongs, searchSongs, suggestSongs } from '../src/playlist/suggest.js'

const song = (id, title, artist, more = {}) => ({ id, title, artist, album: '', duration_sec: id * 10, ...more })
const songs = [
  song(1, 'Alma', 'Anna'), song(2, 'Banán', 'Anna'), song(3, 'Citrom', 'Béla'),
  song(4, 'Dinnye', 'Béla'), song(5, 'Eper', 'Cili'), song(6, 'Az alma', 'Cili'),
]
const ids = (list) => list.map((item) => item.id)

test('suggestions come from the artists of the playlist, in turns, without its own songs', () => {
  assert.deepEqual(ids(suggestSongs([songs[0], songs[2]], songs, [], 2)), [2, 4])
  assert.ok(!ids(suggestSongs([songs[0]], songs)).includes(1))
})

test('an empty playlist gets suggestions from the liked songs, then the newest ones', () => {
  assert.deepEqual(ids(suggestSongs([], songs, [songs[4]], 3)), [5, 6, 4])
  assert.equal(suggestSongs([], songs, []).length, 6)
  assert.deepEqual(suggestSongs([], [], []), [])
})

test('search needs every word and ignores accents', () => {
  assert.deepEqual(ids(searchSongs(songs, 'alma')), [1, 6])
  assert.deepEqual(ids(searchSongs(songs, 'bela dinnye')), [4])
  assert.deepEqual(ids(searchSongs(songs, 'nincs ilyen')), [])
  assert.deepEqual(ids(searchSongs(songs, ' ')), [1, 2, 3, 4, 5, 6])
})

test('sorting never changes the original list', () => {
  const list = [songs[4], songs[0]]
  assert.deepEqual(ids(orderSongs(list, 'title')), [1, 5])
  assert.deepEqual(ids(list), [5, 1])
  assert.equal(orderSongs(list, 'own'), list)
})
