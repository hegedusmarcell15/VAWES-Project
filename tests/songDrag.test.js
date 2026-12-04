import test from 'node:test'
import assert from 'node:assert/strict'
import { DRAG_DISTANCE, HOLD_MS, dragIntent, edgeScroll, hitTarget, springStep, tiltFor } from '../src/drag/songDrag.js'

test('the drag rules use the agreed distance and hold time', () => {
  assert.equal(DRAG_DISTANCE, 6)
  assert.equal(HOLD_MS, 350)
})

test('a mouse drag starts after 6 px, not before', () => {
  assert.equal(dragIntent({ pointerType: 'mouse', dx: 3, dy: 4, heldMs: 50 }), 'wait')
  assert.equal(dragIntent({ pointerType: 'mouse', dx: 6, dy: 0, heldMs: 50 }), 'drag')
  assert.equal(dragIntent({ pointerType: 'pen', dx: 0, dy: -7, heldMs: 10 }), 'drag')
})

test('on touch, moving first is a scroll and holding still starts the drag', () => {
  assert.equal(dragIntent({ pointerType: 'touch', dx: 0, dy: 10, heldMs: 100 }), 'cancel')
  assert.equal(dragIntent({ pointerType: 'touch', dx: 1, dy: 2, heldMs: 200 }), 'wait')
  assert.equal(dragIntent({ pointerType: 'touch', dx: 1, dy: 2, heldMs: 400 }), 'drag')
})

const box = (left, top, right, bottom) => ({ left, top, right, bottom })

test('the pointer finds the target under it, and the later one wins on overlap', () => {
  const targets = [{ id: 'sidebar-1', rect: box(0, 0, 100, 40) }, { id: 'tray-1', rect: box(50, 0, 200, 40) }]
  assert.equal(hitTarget(targets, 20, 20), 'sidebar-1')
  assert.equal(hitTarget(targets, 60, 20), 'tray-1')
  assert.equal(hitTarget(targets, 300, 20), null)
})

test('the card follows without overshooting and settles quickly', () => {
  let state = { x: 0, y: 0, vx: 0, vy: 0 }
  const target = { x: 200, y: -80 }
  let frames = 0
  while (frames < 18) {
    state = springStep(state, target, 1 / 60)
    assert.ok(state.x <= 200 + 1e-9, `overshot x at frame ${frames}`)
    assert.ok(state.y >= -80 - 1e-9, `overshot y at frame ${frames}`)
    frames++
  }
  assert.ok(Math.abs(state.x - 200) < 0.5 && Math.abs(state.y + 80) < 0.5, `not settled: ${state.x}, ${state.y}`)
})

test('the tilt leans with sideways speed and stays within 8 degrees', () => {
  assert.equal(tiltFor(0), 0)
  assert.ok(tiltFor(300) > 0 && tiltFor(-300) < 0)
  assert.equal(tiltFor(100000), 8)
  assert.equal(tiltFor(-100000), -8)
})

test('lists scroll only near their edges, faster closer to the edge', () => {
  assert.equal(edgeScroll(300, 0, 600), 0)
  assert.ok(edgeScroll(20, 0, 600) < 0)
  assert.ok(edgeScroll(590, 0, 600) > 0)
  assert.ok(Math.abs(edgeScroll(1, 0, 600)) > Math.abs(edgeScroll(40, 0, 600)))
  assert.equal(edgeScroll(0, 0, 600), -18)
  assert.equal(edgeScroll(600, 0, 600), 18)
})
