import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { applyFollowResult, followListItems } from '../src/pages/followList.js'

test('the follower and following lists are pages of their own, not hidden inside the profile', async () => {
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8')
  // ProfilePage renders no <Outlet>, so routes nested under it never show.
  assert.match(app, /<Route path="u\/:id" element={<ProfilePage \/>} \/>/)
  assert.match(app, /<Route path="u\/:id\/followers" element={<FollowListPage \/>} \/>/)
  assert.match(app, /<Route path="u\/:id\/following" element={<FollowListPage \/>} \/>/)
})

const list = [
  { id: 59, username: 'ana', avatarUrl: null, followers: 3, isFollowing: false },
  { id: 61, username: 'ben', avatarUrl: null, followers: 9, isFollowing: true },
]

test('the list reads the API answer, a plain array or a page of items', () => {
  assert.deepEqual(followListItems(list), list)
  assert.deepEqual(followListItems({ items: list }), list)
  assert.deepEqual(followListItems(null), [])
})

test('following someone from the list updates only that person', () => {
  const next = applyFollowResult(list, 59, { followed: true, followers: 4 })
  assert.deepEqual(next[0], { ...list[0], isFollowing: true, followers: 4 })
  assert.equal(next[1], list[1])
})

test('unfollowing works with an id given as text', () => {
  const next = applyFollowResult(list, '61', { followed: false, followers: 8 })
  assert.deepEqual(next[1], { ...list[1], isFollowing: false, followers: 8 })
})
