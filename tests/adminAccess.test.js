import test from 'node:test'
import assert from 'node:assert/strict'
import { isAllowedAdmin } from '../src/adminAccess.js'

test('admin access follows the persisted admin flag', () => {
  assert.equal(isAllowedAdmin({ isAdmin: true, email: 'fxadamg@vawes.app' }), true)
  assert.equal(isAllowedAdmin({ isAdmin: true, email: 'someone@example.com' }), true)
  assert.equal(isAllowedAdmin({ isAdmin: false, email: 'fxadamg@vawes.app' }), false)
})

test('admin access rejects missing or malformed user objects', () => {
  assert.equal(isAllowedAdmin(null), false)
  assert.equal(isAllowedAdmin(undefined), false)
  assert.equal(isAllowedAdmin({}), false)
  assert.equal(isAllowedAdmin({ isAdmin: true }), false)
  assert.equal(isAllowedAdmin({ isAdmin: true, email: '' }), false)
  assert.equal(isAllowedAdmin({ isAdmin: true, email: '   ' }), false)
})
