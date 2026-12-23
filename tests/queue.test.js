import assert from 'node:assert/strict'
import test from 'node:test'
import { insertNext, nextRound, shuffleQueue, unshuffleQueue, upcomingOf } from '../src/player/queue.js'
import { pickSimilar, whySimilar } from '../src/player/similar.js'
import { clearUndo, pushUndo, undoEntry, undoLast } from '../src/undo.js'

const songs = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, title: `Song ${i + 1}`, artist_id: i % 4, artist: `Artist ${i % 4}` }))
const ids = (list) => list.map((song) => song.id)

test('shuffle plays every song exactly once', () => {
  const queue = shuffleQueue(songs[4], songs)
  assert.equal(queue[0].id, 5)
  assert.equal(new Set(ids(queue)).size, 20)
  assert.equal(queue.length, 20)
})

test('shuffling in the middle does not bring back songs you already heard', () => {
  const queue = shuffleQueue(songs[2], songs, [1, 2])
  assert.deepEqual(ids(queue.slice(0, 3)), [1, 2, 3])
  assert.equal(upcomingOf(queue, songs[2]).length, 17)
})

test('turning shuffle off restores the order and keeps what you added', () => {
  const added = { id: 99 }
  const queue = [...shuffleQueue(songs[4], songs), added].filter((song) => song.id !== 7)
  const back = unshuffleQueue(songs[4], songs, queue)
  assert.deepEqual(ids(back).slice(0, 7), [1, 2, 3, 4, 5, 99, 6])
  assert.ok(!ids(back).includes(7))
})

test('a new round never starts with the song that just ended', () => {
  for (let i = 0; i < 200; i += 1) assert.notEqual(nextRound(songs[0], songs.slice(0, 3))[0].id, 1)
  assert.deepEqual(ids(nextRound(songs[0], [songs[0]])), [1])
})

test('play next goes right after the current song and never twice', () => {
  const queue = insertNext(songs.slice(0, 5), songs[1], [songs[4], songs[10], songs[1]])
  assert.deepEqual(ids(queue), [1, 2, 5, 11, 3, 4])
})

test('artists you want less of come last, and every pick can be explained', () => {
  const picks = pickSimilar(songs[0], songs, [], { less: ['0'], limit: 19 })
  assert.deepEqual([...new Set(picks.slice(-4).map((song) => song.artist_id))], [0])
  assert.equal(whySimilar(songs[0], songs[4]).kind, 'artist')
  assert.deepEqual(whySimilar(songs[0], songs[1], [{ id: 'p', name: 'Vibe', song_ids: [1, 2] }]).name, 'Vibe')
  assert.equal(whySimilar(null, songs[1]).kind, 'mix')
})

test('undo runs newest first and each entry only once', () => {
  clearUndo()
  const log = []
  const first = pushUndo({ undo: () => log.push('first') })
  pushUndo({ undo: () => log.push('second') })
  assert.equal(undoLast(), true)
  assert.equal(undoEntry(first), true)
  assert.equal(undoEntry(first), false)
  assert.equal(undoLast(), false)
  assert.deepEqual(log, ['second', 'first'])
})
