import test from 'node:test'
import assert from 'node:assert/strict'
import { needsReport, presenceFor, publicCover } from '../src/desktop/presence.js'

const song = {
  id: 'manuel-ringass-el', title: 'Ringass el', artist: 'Manuel', album: 'Orgonabokor',
  artist_id: 'manuel', album_id: '424-orgonabokor', duration_sec: 191, cover_url: '/api/albums/956/cover-image',
}

test('presence links and cover point at the public site and API', () => {
  const now = presenceFor(song, { playing: true, elapsed: 12, duration: 191, speed: 1 })
  assert.equal(now.cover, 'https://api.vawes.app/api/albums/956/cover-image')
  assert.equal(now.albumUrl, 'https://vawes.app/album/424-orgonabokor')
  assert.equal(now.artistUrl, 'https://vawes.app/eloado/manuel')
  assert.equal(now.positionSec, 12)
})

test('no song means nothing to show', () => {
  assert.equal(presenceFor(null, {}), null)
})

test('only https covers reach Discord', () => {
  assert.equal(publicCover('http://example.com/a.jpg'), null)
  assert.equal(publicCover('https://example.com/a.jpg'), 'https://example.com/a.jpg')
})

test('normal playback is not re-reported, seeks and pauses are', () => {
  const at = (elapsed, playing = true) => presenceFor(song, { playing, elapsed, duration: 191, speed: 1 })
  assert.equal(needsReport(at(10), at(15), 5), false)
  assert.equal(needsReport(at(10), at(90), 5), true)
  assert.equal(needsReport(at(10), at(15, false), 5), true)
  assert.equal(needsReport(at(10), null, 1), true)
})

test('the exact file length arriving late is not a new report', () => {
  const before = presenceFor(song, { playing: true, elapsed: 0, duration: 191, speed: 1 })
  const after = presenceFor(song, { playing: true, elapsed: 0.2, duration: 190.97, speed: 1 })
  assert.equal(after.durationSec, 191)
  assert.equal(needsReport(before, after, 0.2), false)
})
