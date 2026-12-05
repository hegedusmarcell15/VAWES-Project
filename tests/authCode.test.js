import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanCode, isCompleteCode } from '../src/auth/code.js'

test('a typed or pasted code keeps only its first six digits', () => {
  assert.equal(cleanCode('123 456'), '123456')
  assert.equal(cleanCode('12-34-56-78'), '123456')
  assert.equal(cleanCode('abc'), '')
  assert.equal(cleanCode(undefined), '')
})

test('a code is complete at exactly six digits', () => {
  assert.equal(isCompleteCode('12345'), false)
  assert.equal(isCompleteCode('123456'), true)
  assert.equal(isCompleteCode('12 34 56'), true)
})
