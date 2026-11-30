import test from 'node:test'
import assert from 'node:assert/strict'
import { hexToHsv, hsvToHex, normalizeHex } from '../src/colorUtils.js'

test('normalizeHex accepts short and long hex values', () => {
  assert.equal(normalizeHex('#ABC'), '#aabbcc')
  assert.equal(normalizeHex('ff0000'), '#ff0000')
  assert.equal(normalizeHex('  #00FF7F  '), '#00ff7f')
})

test('normalizeHex rejects malformed values', () => {
  assert.equal(normalizeHex(''), null)
  assert.equal(normalizeHex('#12'), null)
  assert.equal(normalizeHex('#gggggg'), null)
  assert.equal(normalizeHex(null), null)
  assert.equal(normalizeHex(42), null)
})

test('hexToHsv maps primaries to their hue angles', () => {
  const red = hexToHsv('#ff0000')
  assert.equal(red.h, 0)
  assert.equal(red.s, 1)
  assert.equal(red.v, 1)

  const green = hexToHsv('#00ff00')
  assert.equal(green.h, 120)

  const blue = hexToHsv('#0000ff')
  assert.equal(blue.h, 240)
})

test('hexToHsv reports grey as unsaturated', () => {
  const grey = hexToHsv('#808080')
  assert.equal(grey.h, 0)
  assert.equal(grey.s, 0)
  assert.ok(Math.abs(grey.v - 128 / 255) < 1e-9)
})

test('hsvToHex wraps hue and clamps saturation and brightness', () => {
  assert.equal(hsvToHex(0, 1, 1), '#ff0000')
  assert.equal(hsvToHex(120, 1, 1), '#00ff00')
  assert.equal(hsvToHex(240, 1, 1), '#0000ff')
  assert.equal(hsvToHex(360, 1, 1), '#ff0000')
  assert.equal(hsvToHex(0, 2, 2), '#ff0000')
  assert.equal(hsvToHex(0, -1, 1), '#ffffff')
})

test('hex values survive an hsv round trip', () => {
  for (const hex of ['#7c5cff', '#2dd4ff', '#ff4fd8', '#202a30', '#ffffff', '#000000', '#a98f92']) {
    const { h, s, v } = hexToHsv(hex)
    assert.equal(hsvToHex(h, s, v), hex, `${hex} did not round trip`)
  }
})
