import test from 'node:test'
import assert from 'node:assert/strict'
import { hubUrl, livePosition, sameSongId, shouldResync } from '../src/listening/live.js'

const playing = { positionSec: 30, playing: true }
const paused = { positionSec: 30, playing: false }

test('livePosition advances only while playing', () => {
  assert.equal(livePosition(playing, 1000, 6000), 35)
  assert.equal(livePosition(paused, 1000, 6000), 30)
  assert.equal(livePosition(null, 1000, 6000), 0)
})

test('livePosition is capped at the song length when known', () => {
  assert.equal(livePosition(playing, 0, 600_000, 200), 200)
})

test('shouldResync allows a 2 second gap', () => {
  assert.equal(shouldResync(34, playing, 1000, 6000), false)
  assert.equal(shouldResync(37, playing, 1000, 6000), false)
  assert.equal(shouldResync(37.5, playing, 1000, 6000), true)
  assert.equal(shouldResync(20, paused, 1000, 6000), true)
})

test('hubUrl sits under the API base', () => {
  assert.equal(hubUrl('http://localhost:5121/api'), 'http://localhost:5121/api/hubs/listening')
  assert.equal(hubUrl('https://vawes.app/api/'), 'https://vawes.app/api/hubs/listening')
})

test('sameSongId compares numbers and strings', () => {
  assert.equal(sameSongId(5, '5'), true)
  assert.equal(sameSongId('a', 'b'), false)
  assert.equal(sameSongId(null, null), false)
})
