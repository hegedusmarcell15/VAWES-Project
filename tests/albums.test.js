import test from 'node:test'
import assert from 'node:assert/strict'
import { albumsOfArtist, findAlbum, joinAlbums } from '../src/albums.js'

const album = (id, title, artist, tracks = 1, cover_url = null) => ({ id, title, artist, tracks, duration_sec: tracks * 100, cover_url })

test('an album split by its guests becomes one, and its songs move with it', () => {
  const { albums, songs } = joinAlbums(
    [album('a', 'UTOPIA', 'Travis Scott, SZA', 1, '/cover'), album('b', 'Utopia', 'Travis Scott', 6), album('c', 'UTOPIA', 'Travis Scott, Drake')],
    [{ id: 1, album_id: 'a' }, { id: 2, album_id: 'b' }, { id: 3, album_id: null }],
  )
  assert.equal(albums.length, 1)
  assert.deepEqual([albums[0].id, albums[0].artist, albums[0].tracks, albums[0].duration_sec, albums[0].cover_url], ['b', 'Travis Scott', 8, 800, '/cover'])
  assert.deepEqual(songs.map((song) => song.album_id), ['b', 'b', null])
  assert.equal(findAlbum({ albums }, 'c'), albums[0])
})

test('different albums with the same title stay apart', () => {
  const list = [album('a', 'Greatest Hits', 'Foo Fighters'), album('b', 'Greatest Hits', '2Pac, Dr. Dre')]
  assert.deepEqual(joinAlbums(list, []).albums, list)
})

test('the album belongs to the artists on every part, also if one part lists them later', () => {
  const { albums } = joinAlbums([album('a', 'VULTURES 1', 'Kanye West, Ty Dolla $ign', 8), album('b', 'VULTURES 1', '¥$, Kanye West, Ty Dolla $ign', 6)], [])
  assert.equal(albums[0].artist, 'Kanye West, Ty Dolla $ign')
  assert.equal(albums[0].id, 'a')
})

test('a part that shares an artist with two groups joins them', () => {
  const { albums } = joinAlbums([album('a', 'X', 'One', 2), album('b', 'X', 'Two'), album('c', 'X', 'One, Two')], [])
  assert.equal(albums.length, 1)
  assert.equal(albums[0].artist, 'One')
})

test('an artist page lists the albums where they are the main artist', () => {
  const list = [album('a', 'A', 'Akon, Eminem'), album('b', 'B', 'Eminem')]
  assert.deepEqual(albumsOfArtist(list, 'eminem').map((item) => item.id), ['b'])
})
