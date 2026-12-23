import assert from 'node:assert/strict'
import test from 'node:test'
import { DAY_MS, deviceName, pickOffer, positionNow, queueIdsFrom, readDevices, shouldReport, songsByIds } from '../src/devices/deviceLogic.js'

const NOW = 1_800_000_000_000
const phone = { deviceId: 'phone', name: 'iPhone', online: true, songId: '3', position: 80, playing: true, queueIds: ['3'], ageMs: 5000 }
const read = (...list) => readDevices(list, NOW)

test('names a device from its browser', () => {
  assert.equal(deviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36'), 'Chrome on Windows')
  assert.equal(deviceName('Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36 Edg/140.0'), 'Edge on Windows')
  assert.equal(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18 Safari/604.1', true), 'iPhone')
  assert.equal(deviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Version/18 Safari/605', true), 'iPad')
  assert.equal(deviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Version/18 Safari/605'), 'Safari on Mac')
  assert.equal(deviceName('Mozilla/5.0 (Linux; Android 15; Pixel) Chrome/140 Mobile Safari/537', true), 'Chrome on Android')
  assert.equal(deviceName('Mozilla/5.0 (Windows NT 10.0) Chrome/140.0', false, true), 'VAWES on Windows')
  assert.equal(deviceName(''), 'VAWES')
})

test('the position moves on only while the device really plays', () => {
  const [live] = read(phone)
  assert.equal(positionNow(live, NOW), 85)
  assert.equal(positionNow(live, NOW + 10_000), 95)
  assert.equal(positionNow(live, NOW + 1_000_000, 200), 200)
  assert.equal(positionNow(read({ ...phone, playing: false })[0], NOW), 80)
  assert.equal(positionNow(read({ ...phone, online: false })[0], NOW), 80)
})

test('offers the newest other device', () => {
  const laptop = { ...phone, deviceId: 'laptop', playing: false, ageMs: 1000 }
  const options = { deviceId: 'here', now: NOW }
  assert.equal(pickOffer(read(laptop, phone), options).deviceId, 'phone') // playing goes first
  assert.equal(pickOffer(read(laptop, { ...phone, playing: false }), options).deviceId, 'laptop')
})

test('offers nothing that is old, unknown, already older than here, or this device', () => {
  const options = { deviceId: 'here', now: NOW }
  assert.equal(pickOffer([], options), null)
  assert.equal(pickOffer(read({ ...phone, deviceId: 'here' }), options), null)
  assert.equal(pickOffer(read({ ...phone, ageMs: DAY_MS + 1 }), options), null)
  assert.equal(pickOffer(read({ ...phone, songId: null }), options), null)
  assert.equal(pickOffer(read(phone), { ...options, lastPlayedAt: NOW - 1000 }), null)
  assert.equal(pickOffer(read(phone), { ...options, knowsSong: () => false }), null)
})

test('reads whatever the server sends', () => {
  assert.deepEqual(readDevices(null), [])
  assert.deepEqual(read(null, {}, { deviceId: 'x' }).map((device) => [device.deviceId, device.seenAt, device.queueIds]), [['x', NOW, []]])
})

test('queue ids start at the current song and stay under 200', () => {
  const songs = Array.from({ length: 300 }, (_, i) => ({ id: i }))
  const ids = queueIdsFrom(songs, songs[50])
  assert.equal(ids[0], '50')
  assert.equal(ids[1], '51')
  assert.equal(ids.length, 200)
  assert.deepEqual(queueIdsFrom([{ id: 1 }], { id: 9 }), ['9', '1'])
  assert.deepEqual(songsByIds(songs, ['2', 'gone', 1]).map((song) => song.id), [2, 1])
  assert.deepEqual(songsByIds(songs, null), [])
})

test('reports changes and jumps, and otherwise only every 15 seconds', () => {
  const last = { songId: 1, position: 10, playing: true, rate: 1, at: NOW }
  const after = (seconds, changes) => ({ ...last, position: 10 + seconds, at: NOW + seconds * 1000, ...changes })
  assert.equal(shouldReport(null, last), true)
  assert.equal(shouldReport(last, after(5)), false)
  assert.equal(shouldReport(last, after(15)), true)
  assert.equal(shouldReport(last, after(2, { songId: 2 })), true)
  assert.equal(shouldReport(last, after(2, { playing: false })), true)
  assert.equal(shouldReport(last, after(2, { position: 60 })), true)
  const paused = { ...last, playing: false }
  assert.equal(shouldReport(paused, { ...paused, at: NOW + 60_000 }), false)
  // A slowed song moves slower; that is not a jump.
  assert.equal(shouldReport({ ...last, rate: 0.5 }, after(12, { position: 16, rate: 0.5 })), false)
})
