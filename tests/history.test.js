import assert from 'node:assert/strict'
import test from 'node:test'
import { describeChange, readTime, relativeTime } from '../src/history/historyUtils.js'

const now = Date.UTC(2026, 5, 10, 12, 0, 0)

test('server times without a zone are UTC', () => {
  assert.equal(readTime('2026-06-10T12:00:00'), now)
  assert.equal(readTime('2026-06-10T12:00:00Z'), now)
  assert.equal(readTime('2026-06-10T14:00:00+02:00'), now)
})

test('relative times in the three languages, then the date', () => {
  assert.equal(relativeTime('2026-06-10T11:59:40Z', 'en', 'just now', now), 'just now')
  assert.equal(relativeTime('2026-06-10T12:05:00Z', 'en', 'just now', now), 'just now')
  assert.equal(relativeTime('2026-06-10T11:55:00Z', 'en', '', now), '5 minutes ago')
  assert.equal(relativeTime('2026-06-10T09:00:00Z', 'hu', '', now), '3 órával ezelőtt')
  assert.equal(relativeTime('2026-06-09T12:00:00Z', 'zh', '', now), '昨天')
  assert.match(relativeTime('2026-05-01T12:00:00Z', 'en', '', now), /May 1, 2026/)
  assert.equal(relativeTime('nonsense', 'en', '', now), '')
})

test('says what a change did', () => {
  assert.equal(describeChange({ action: 'added', addedSongIds: ['1'], removedSongIds: [] }).key, 'added')
  assert.equal(describeChange({ action: 'added', addedSongIds: ['1'], removedSongIds: ['2'] }).key, 'both')
  assert.equal(describeChange({ action: 'removed', removedSongIds: ['2'] }).key, 'removed')
  assert.equal(describeChange({ action: 'reordered' }).key, 'reordered')
  assert.equal(describeChange({ action: 'renamed', oldName: 'a', newName: 'b' }).key, 'renamed')
  assert.equal(describeChange({ action: 'restored', addedSongIds: ['1'] }).key, 'restored')
})
