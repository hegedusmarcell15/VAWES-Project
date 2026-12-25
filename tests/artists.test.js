import test from 'node:test'
import assert from 'node:assert/strict'
import { artistNames, findArtist, singleArtists, songsOfArtist } from '../src/artists.js'

const artists = [
  { id: 'akon', name: 'Akon' },
  { id: 'akon-eminem', name: 'Akon, Eminem' },
  { id: 'akonda', name: 'Akonda' },
]
const songs = [
  { id: 1, artist: 'Akon' },
  { id: 2, artist: 'Akon, Eminem' },
  { id: 3, artist: 'Akonda' },
]
const catalog = { artists, singleArtists: singleArtists(artists), songs }

test('guests are split from the main artist', () => {
  assert.deepEqual(artistNames('Akon, Eminem'), ['Akon', 'Eminem'])
  assert.deepEqual(artistNames('Akon'), ['Akon'])
  assert.deepEqual(artistNames(null), [])
})

test('band names stay whole', () => {
  assert.deepEqual(artistNames('Lil Jon & The East Side Boyz, Ying Yang Twins'), ['Lil Jon & The East Side Boyz', 'Ying Yang Twins'])
  assert.deepEqual(artistNames('Kali Uchis, Tyler, The Creator, Syd'), ['Kali Uchis', 'Tyler, The Creator', 'Syd'])
})

test('every artist is listed once, on their own', () => {
  assert.deepEqual(catalog.singleArtists.map((artist) => artist.name), ['Akon', 'Eminem', 'Akonda'])
  assert.equal(catalog.singleArtists[0], artists[0])
})

test('an artist is found by id, by name and by an old shared page', () => {
  assert.equal(findArtist(catalog, 'akon').name, 'Akon')
  assert.equal(findArtist(catalog, 'Eminem').name, 'Eminem')
  assert.equal(findArtist(catalog, 'akon-eminem').name, 'Akon')
  assert.equal(findArtist(catalog, 'nobody'), undefined)
})

test('an artist page has the songs with guests and the songs as a guest', () => {
  assert.deepEqual(songsOfArtist(songs, { name: 'Akon' }).map((song) => song.id), [1, 2])
  assert.deepEqual(songsOfArtist(songs, { name: 'Eminem' }).map((song) => song.id), [2])
})
