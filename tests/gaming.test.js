import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_KEYS, gameChanges, keyNames, normalizeGaming, shortcutFrom, wishesFor } from '../src/desktop/gaming.js'
import { presenceFor } from '../src/desktop/presence.js'

const press = (code, held = {}) => shortcutFrom({ code, ...held })

test('nothing is switched on until the person does it', () => {
  const gaming = normalizeGaming(null)
  assert.deepEqual(wishesFor(gaming), { shortcuts: {}, quiet: false, games: [] })
  assert.deepEqual(gaming.keys, DEFAULT_KEYS)
})

test('broken saved choices are repaired', () => {
  const gaming = normalizeGaming({ quiet: 7, keys: { next: 5 }, games: [{ exe: 'cs2.exe', volume: 4 }, { exe: 'cs2.exe' }, {}, null] })
  assert.equal(gaming.quiet, 1)
  assert.equal(gaming.keys.next, DEFAULT_KEYS.next)
  assert.deepEqual(gaming.games, [{ exe: 'cs2.exe', name: 'cs2.exe', playlistId: null, volume: 1 }])
})

test('shortcuts rest while a new one is typed', () => {
  const gaming = normalizeGaming({ shortcuts: true, quiet: 0.25 })
  assert.equal(Object.keys(wishesFor(gaming).shortcuts).length, 5)
  assert.deepEqual(wishesFor(gaming, true).shortcuts, {})
  assert.equal(wishesFor(gaming).quiet, true)
})

test('a shortcut needs Ctrl, Alt or Win, or an F-key', () => {
  assert.equal(press('KeyM', { ctrlKey: true, altKey: true }), 'Control+Alt+KeyM')
  assert.equal(press('F9'), 'F9')
  assert.equal(press('KeyM'), null)
  assert.equal(press('KeyM', { shiftKey: true }), null)
  assert.equal(press('ControlLeft', { ctrlKey: true }), null)
  assert.deepEqual(keyNames('Control+Alt+ArrowRight'), ['Ctrl', 'Alt', '→'])
  assert.deepEqual(keyNames('Alt+KeyM'), ['Alt', 'M'])
})

test('opened and closed games are found', () => {
  assert.deepEqual(gameChanges(['a.exe'], ['b.exe']), { opened: ['b.exe'], closed: ['a.exe'] })
  assert.deepEqual(gameChanges(['a.exe'], ['a.exe']), { opened: [], closed: [] })
})

test('the Discord link is only there when friends may join', () => {
  const song = { title: 'X' }
  assert.equal(presenceFor(song, { userId: 7 }).joinUrl, 'https://vawes.app/egyutt/7')
  assert.equal(presenceFor(song, {}).joinUrl, null)
})
