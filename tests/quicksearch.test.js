import assert from 'node:assert/strict'
import test from 'node:test'
import { buildIndex, oneTypo, searchIndex } from '../src/quicksearch/search.js'

const song = (id, name, artist = '', album = '') => ({ kind: 'song', name, extra: `${artist} ${album}`, item: { id } })
const names = (entries, text) => searchIndex(buildIndex(entries), text).map((entry) => entry.name)

test('titles that start with the text come first', () => {
  const list = [song(1, 'Sunrise'), song(2, 'Here comes the sun'), song(3, 'Sun'), song(4, 'Rain', 'Sun Kings'), song(5, 'Misunderstood')]
  assert.deepEqual(names(list, 'sun'), ['Sun', 'Sunrise', 'Here comes the sun', 'Rain', 'Misunderstood'])
})

test('Hungarian accents and capitals do not matter', () => {
  const list = [song(1, 'Őszi tűz'), song(2, 'Árvíztűrő')]
  assert.deepEqual(names(list, 'oszi TUZ'), ['Őszi tűz'])
  assert.deepEqual(names(list, 'árvizt'), ['Árvíztűrő'])
})

test('finds a song by title and artist together, in any order', () => {
  const list = [song(1, 'Hello', 'Adele'), song(2, 'Hello', 'Lionel Richie')]
  assert.equal(searchIndex(buildIndex(list), 'adele hello')[0].item.id, 1)
  assert.equal(names(list, 'hello adele').length, 1)
})

test('an artist comes before the songs with the same name', () => {
  const list = [song(1, 'Queen'), { kind: 'artist', name: 'Queen', extra: '', item: { id: 9 } }]
  assert.equal(searchIndex(buildIndex(list), 'queen')[0].kind, 'artist')
})

test('one wrong letter is forgiven only when nothing else matches', () => {
  const list = [song(1, 'Halleluja'), song(2, 'Something')]
  assert.deepEqual(names(list, 'haleluja'), ['Halleluja'])
  assert.deepEqual(names(list, 'soemth'), ['Something'])
  assert.deepEqual(names([...list, song(3, 'Haleluja dance')], 'haleluja'), ['Haleluja dance'])
  assert.deepEqual(names(list, 'xyz'), [])
})

test('oneTypo', () => {
  assert.ok(oneTypo('adele', 'adela'))
  assert.ok(oneTypo('adel', 'adele'))
  assert.ok(oneTypo('adlee', 'adele'))
  assert.ok(!oneTypo('adele', 'abba'))
  assert.ok(!oneTypo('adele', 'edela'))
})

test('Chinese titles match in the middle', () => {
  assert.deepEqual(names([song(1, '月亮代表我的心')], '代表'), ['月亮代表我的心'])
})

test('empty text and only punctuation find nothing', () => {
  assert.deepEqual(names([song(1, '???')], '  '), [])
  assert.deepEqual(names([song(1, '???')], '?'), [])
})

test('one kind cannot fill the whole list', () => {
  const many = Array.from({ length: 50 }, (_, i) => song(i, `Love ${i}`))
  const found = searchIndex(buildIndex([...many, { kind: 'album', name: 'A lovely day', extra: '', item: { id: 1 } }]), 'love')
  assert.equal(found.filter((entry) => entry.kind === 'song').length, 8)
  assert.equal(found.at(-1).kind, 'album')
})

test('stays fast with 5000 songs', () => {
  const index = buildIndex(Array.from({ length: 5000 }, (_, i) => song(i, `Song number ${i}`, `Artist ${i % 300}`, `Album ${i % 900}`)))
  const start = performance.now()
  for (const text of ['s', 'song 49', 'artist 12', 'zzzzzz', 'numebr']) searchIndex(index, text)
  assert.ok(performance.now() - start < 500)
})
