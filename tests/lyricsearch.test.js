import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchLyrics, savedLyrics } from '../src/api/lyrics.js'
import { findLyricLine, highlightParts, isLyricQuery, searchLyrics } from '../src/smart/lyricSearch.js'

const synced = {
  syncedLyrics: '[00:10.00] Walking home through silver rain\n[00:14.50] I don\'t need the morning light\n[00:20.00] Hajnalban még égnek a lámpák\n[00:25.00] 今晚的月亮很圆',
  plainLyrics: 'not used',
}
const plain = { syncedLyrics: null, plainLyrics: 'First line here\n\nPaper boats on the river\nSailing to nowhere' }

test('finds a line and its time, without caring about case, accents or apostrophes', () => {
  assert.deepEqual(findLyricLine(synced, 'through SILVER rain'), { text: 'Walking home through silver rain', time: 10, exact: true })
  assert.equal(findLyricLine(synced, 'dont need the mor').time, 14.5)
  assert.equal(findLyricLine(synced, 'hajnalban meg egnek').time, 20)
  assert.equal(findLyricLine(synced, '月亮很圆').time, 25)
})

test('finds words that run over two lines', () => {
  const match = findLyricLine(synced, 'silver rain i dont need')
  assert.equal(match.time, 10)
  assert.match(match.text, / \/ /)
})

test('plain lyrics have no time', () => {
  assert.deepEqual(findLyricLine(plain, 'boats on the river'), { text: 'Paper boats on the river', time: null, exact: true })
})

test('a slightly wrong line is found, a different one is not', () => {
  assert.equal(findLyricLine(synced, 'walking back home through silver rain').exact, false)
  assert.equal(findLyricLine(synced, 'river home rain'), null)
  assert.equal(findLyricLine(synced, 'lver rain'), null)
  assert.equal(findLyricLine(null, 'silver rain'), null)
  assert.equal(findLyricLine(synced, '...'), null)
})

test('exact matches come first', () => {
  const loose = { syncedLyrics: null, plainLyrics: 'rain of silver through the night' }
  const found = searchLyrics([{ song: { id: 1 }, lyrics: loose }, { song: { id: 2 }, lyrics: synced }], 'through silver rain')
  assert.deepEqual(found.map((match) => match.song.id), [2, 1])
})

test('long enough to be a lyric line', () => {
  assert.equal(isLyricQuery('through silver rain'), true)
  assert.equal(isLyricQuery('silver rain'), false)
  assert.equal(isLyricQuery('月亮很圆'), true)
  assert.equal(isLyricQuery('月亮'), false)
})

test('the typed words are highlighted and no text is lost', () => {
  const parts = highlightParts('Walking home, through silver rain', 'home thr')
  assert.equal(parts.map((part) => part.text).join(''), 'Walking home, through silver rain')
  assert.deepEqual(parts.filter((part) => part.hit).map((part) => part.text), ['home,', 'through'])
  assert.deepEqual(highlightParts('今晚的月亮很圆', '月亮').filter((part) => part.hit), [{ text: '月亮', hit: true }])
})

test('a failed request is not remembered as "no lyrics", a real miss is', async () => {
  const realFetch = globalThis.fetch
  const song = { id: 1, title: 'Glass Rain', artist: 'Someone' }
  try {
    globalThis.fetch = async () => { throw new Error('offline') }
    assert.equal(await fetchLyrics(song), null)
    assert.equal(savedLyrics(song), undefined)
    globalThis.fetch = async (url) => (String(url).includes('/get?') ? new Response('{}', { status: 404 }) : Response.json([]))
    assert.equal(await fetchLyrics(song), null)
    assert.equal(savedLyrics(song), null)
  } finally {
    globalThis.fetch = realFetch
  }
})

test('after "too many requests" nothing is asked for a while', async () => {
  const realFetch = globalThis.fetch
  let calls = 0
  try {
    globalThis.fetch = async () => {
      calls += 1
      return new Response('', { status: 429, headers: { 'Retry-After': '30' } })
    }
    await fetchLyrics({ id: 2, title: 'Paper Boats', artist: 'Someone' })
    await fetchLyrics({ id: 3, title: 'Lamps', artist: 'Someone' })
    assert.equal(calls, 1)
  } finally {
    globalThis.fetch = realFetch
  }
})
