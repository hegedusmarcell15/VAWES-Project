import test from 'node:test'
import assert from 'node:assert/strict'

// A fake animation-frame clock, so the loop can be stepped by hand.
let queued = null
let nextId = 0
globalThis.requestAnimationFrame = (callback) => { queued = callback; return ++nextId }
globalThis.cancelAnimationFrame = () => { queued = null }
const frame = (ms) => { const callback = queued; queued = null; callback?.(ms) }

const { binsFrom, connectAnalyser, isRunning, onFrame, signal, watch } = await import('../src/player/musicLevel.js')

test('the loop only runs while something is subscribed', () => {
  assert.equal(isRunning(), false)
  const off = onFrame(() => {})
  assert.equal(isRunning(), true)
  off()
  assert.equal(isRunning(), false)
})

test('with no analyser the signal stays silent and nothing throws', () => {
  connectAnalyser(() => null)
  const off = onFrame(() => {})
  for (let ms = 16; ms < 100; ms += 16) frame(ms)
  assert.equal(signal.level, 0)
  assert.equal(signal.live, false)
  off()
  connectAnalyser(null)
})

test('watched elements get the level written as CSS variables', () => {
  const written = {}
  const el = { style: { setProperty: (name, value) => { written[name] = value } } }
  const off = watch(el)
  frame(16)
  assert.equal(written['--lvl'], '0.000')
  assert.equal(written['--kick'], '0.000')
  off()
  assert.equal(isRunning(), false)
})

test('a loud spectrum fills every band and silence fills none', () => {
  const out = new Float32Array(64)
  binsFrom(new Uint8Array(1024).fill(255), 48000, out)
  assert.ok(out.every((value) => value > 0.9), 'every band is loud')
  binsFrom(new Uint8Array(1024), 48000, out)
  assert.ok(out.every((value) => value === 0), 'every band is silent')
})

const fakeAnalyser = (loudness) => ({
  context: { sampleRate: 48000 },
  frequencyBinCount: 1024,
  getByteFrequencyData: (array) => array.fill(loudness()),
})

test('steady music sits at a calm middle level instead of pinning to the top', () => {
  connectAnalyser(() => fakeAnalyser(() => 200))
  const off = onFrame(() => {})
  for (let ms = 16; ms < 4000; ms += 16) frame(ms)
  assert.equal(signal.live, true)
  assert.ok(signal.level > 0.2 && signal.level < 0.6, `level was ${signal.level}`)
  off()
  connectAnalyser(null)
})

test('beats push the level up and fire a kick', () => {
  let n = 0
  // a quiet bed with a loud hit every 30 frames (about two beats a second)
  connectAnalyser(() => fakeAnalyser(() => (n % 30 < 3 ? 230 : 90)))
  const off = onFrame(() => { n += 1 })
  let highest = 0
  let kicked = false
  for (let ms = 16; ms < 6000; ms += 16) {
    frame(ms)
    if (n > 120) { highest = Math.max(highest, signal.level); kicked ||= signal.kick > 0.5 }
  }
  assert.ok(highest > 0.7, `peak level was ${highest}`)
  assert.ok(kicked, 'a beat fired the kick')
  off()
  connectAnalyser(null)
})
