import assert from 'node:assert/strict'
import test from 'node:test'
import { REMIX_PRESETS } from '../src/remix/remix.js'
import { decodeRemix, encodeRemix, normalizeVersions, presetOf } from '../src/remix/versions.js'

test('a shared link gives back the same settings and the song', () => {
  for (const preset of Object.values(REMIX_PRESETS)) {
    assert.deepEqual(decodeRemix(encodeRemix(17, preset)), { ...preset, songId: '17' })
  }
  assert.equal(encodeRemix(17, REMIX_PRESETS.slowed), '82.1.45.20.17')
  assert.equal(decodeRemix(encodeRemix('a1b2-c3', { speed: 1.1, pitch: false })).songId, 'a1b2-c3')
})

test('the code survives being put in an address', () => {
  const url = new URL(`https://example.com/?remix=${encodeURIComponent(encodeRemix(17, REMIX_PRESETS.hall))}`)
  assert.equal(decodeRemix(url.searchParams.get('remix')).reverb, 0.7)
})

test('damaged links give null', () => {
  for (const code of [null, undefined, '', 'x', '82.1.45.20', '82.1.45.20.', '82.5.45.20.17', '82.1.45.20.<b>', '-5.1.0.0.3', '82.1.45.20.17 ', `82.1.1.1.${'9'.repeat(200)}`]) {
    assert.equal(decodeRemix(code), null, String(code))
  }
  assert.equal(encodeRemix(null, REMIX_PRESETS.bass), '')
  assert.equal(encodeRemix(1, null), '')
})

test('settings outside the limits are pulled back', () => {
  const remix = decodeRemix('999.0.999.999.4')
  assert.deepEqual(remix, { speed: 1.5, pitch: false, reverb: 1, bass: 12, songId: '4' })
  assert.equal(decodeRemix('0.1.0.0.4').speed, 0.5)
})

test('saved versions skip damaged entries', () => {
  assert.deepEqual(normalizeVersions('nope'), [])
  const list = normalizeVersions([null, { id: 1 }, { id: 2, songId: 9, name: '  Night drive ', remix: { speed: 0.8 } }, { id: 3, songId: 9, remix: 'x' }])
  assert.equal(list.length, 1)
  assert.equal(list[0].name, 'Night drive')
  assert.equal(list[0].remix.songId, '9')
})

test('recognises which preset is on', () => {
  assert.equal(presetOf({ ...REMIX_PRESETS.bass, songId: '3' }, REMIX_PRESETS), 'bass')
  assert.equal(presetOf({ ...REMIX_PRESETS.bass, bass: 4 }, REMIX_PRESETS), null)
  assert.equal(presetOf(null, REMIX_PRESETS), null)
})
