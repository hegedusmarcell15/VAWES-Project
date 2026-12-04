import test from 'node:test'
import assert from 'node:assert/strict'
import { resumeFrom } from '../src/player/resume.js'

test('a song resumes where it was left off', () => {
  assert.equal(resumeFrom(120, 295, 0), 120)
  assert.equal(resumeFrom(120, 295, 6), 120)
})

test('the first few seconds and the last few seconds start from the top', () => {
  assert.equal(resumeFrom(3, 295, 0), 0)
  assert.equal(resumeFrom(292, 295, 0), 0)
  assert.equal(resumeFrom(Number.NaN, 295, 0), 0)
})

test('a spot inside the crossfade at the end starts from the top, not straight into the next song', () => {
  // A 6 s crossfade starts the next song at 289 s, so a song left there must not resume there.
  assert.equal(resumeFrom(289, 295, 6), 0)
  assert.equal(resumeFrom(285, 295, 6), 0)
  assert.equal(resumeFrom(282, 295, 12), 0)
  assert.equal(resumeFrom(270, 295, 6), 270)
})

test('without a known length the saved spot is kept', () => {
  assert.equal(resumeFrom(200, 0, 6), 200)
})
