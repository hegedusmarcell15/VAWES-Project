import assert from 'node:assert/strict'
import test from 'node:test'
import { arrangeLibrary, coversOf, isQueued, kindOf, loadLibrary, rememberPlayed, saveLibrary } from '../src/library/libraryUtils.js'

const store = new Map()
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, value),
}

const songs = ['Night Drive', 'Glass Rain', 'Slow Tide', 'Árvíz', 'Echo'].map((title, i) => ({ id: `s${i}`, title, artist: 'Nova', cover_url: `/c${i}` }))
const songsById = new Map(songs.map((song) => [song.id, song]))
const playlists = [
  { id: 'a', name: 'Vibe', type: 'mine', is_owner: true, minutes: 10, song_ids: ['s0', 's1'] },
  { id: 'b', name: 'Edzés', type: 'mine', is_owner: false, minutes: 90, song_ids: ['s3', 'gone'] },
  { id: 'c', name: 'Mix', type: 'vawes', minutes: 40, song_ids: [] },
]
const ids = (options) => arrangeLibrary({ playlists, songsById, filter: 'all', sort: 'recent', pinned: [], played: {}, ...options }).map((row) => row.playlist.id)

test('recent: played last comes first, then the newest', () => {
  assert.deepEqual(ids({}), ['c', 'b', 'a'])
  assert.deepEqual(ids({ played: { a: 200, b: 100 } }), ['a', 'b', 'c'])
})

test('sorts by name and length, and pinned lists stay on top', () => {
  assert.deepEqual(ids({ sort: 'name' }), ['b', 'c', 'a'])
  assert.deepEqual(ids({ sort: 'length' }), ['b', 'c', 'a'])
  assert.deepEqual(ids({ sort: 'length', pinned: ['a'] }), ['a', 'b', 'c'])
})

test('filters by who the playlist belongs to', () => {
  assert.deepEqual(playlists.map(kindOf), ['mine', 'shared', 'vawes'])
  assert.deepEqual(ids({ filter: 'shared' }), ['b'])
})

test('search finds names and songs, without accents', () => {
  assert.deepEqual(ids({ query: 'edzes' }), ['b'])
  const [row] = arrangeLibrary({ playlists, songsById, query: 'arviz', filter: 'all', sort: 'recent', pinned: [], played: {} })
  assert.equal(row.playlist.id, 'b')
  assert.equal(row.match.title, 'Árvíz')
  assert.deepEqual(ids({ query: 'nothing like this' }), [])
})

test('a list without a photo uses its song covers', () => {
  assert.deepEqual(coversOf({ cover_url: '/own' }, songs), ['/own'])
  assert.equal(coversOf({}, songs).length, 4)
  assert.deepEqual(coversOf({}, songs.slice(0, 3)), ['/c0'])
  assert.deepEqual(coversOf({}, []), [])
})

test('knows which list is playing, also when shuffled', () => {
  assert.equal(isQueued(songs, [...songs].reverse()), true)
  assert.equal(isQueued(songs.slice(0, 2), songs), false)
  assert.equal(isQueued([], []), false)
})

test('settings are kept per user and survive broken storage', () => {
  saveLibrary(1, { view: 'list', pinned: ['a'] })
  rememberPlayed(1, 'b')
  assert.equal(loadLibrary(1).view, 'list')
  assert.ok(loadLibrary(1).played.b > 0)
  assert.equal(loadLibrary(2).view, 'grid')
  store.set('vawes-library:3', '{broken')
  assert.equal(loadLibrary(3).sort, 'recent')
})
