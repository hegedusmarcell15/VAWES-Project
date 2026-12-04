import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_STYLE, GROUPS, LEGACY, normalizeStyle, optionOf } from '../src/profile/catalog.js'

const group = (key) => GROUPS.find((item) => item.key === key)
const count = (key) => group(key).options.filter((option) => option.id !== 'none').length

test('every group has ten more options than before', () => {
  assert.equal(count('avatarShape'), 16)
  assert.equal(count('avatarFrame'), 20)
  assert.equal(count('aura'), 19)
  assert.equal(count('bannerFrame'), 25)
  assert.equal(count('bannerEffect'), 29)
  assert.equal(count('nameEffect'), 24)
  assert.equal(count('backdrop'), 15)
  assert.equal(count('accent'), 18)
})

test('every option has a Hungarian, English and Chinese label', () => {
  for (const { key, options } of GROUPS) {
    for (const option of options) {
      for (const language of ['hu', 'en', 'zh']) {
        assert.ok(option.label?.[language]?.trim(), `${key}.${option.id} is missing its ${language} label`)
      }
    }
  }
})

test('option ids are unique within each group', () => {
  for (const { key, options } of GROUPS) {
    const ids = options.map((option) => option.id)
    assert.equal(new Set(ids).size, ids.length, `${key} has duplicate ids`)
  }
})

test('every legacy id maps to an option that exists', () => {
  for (const [key, map] of Object.entries(LEGACY)) {
    for (const [oldId, newId] of Object.entries(map)) {
      assert.ok(optionOf(key, newId), `${key}: ${oldId} -> ${newId} points nowhere`)
    }
  }
})

test('an old accessory lands in the aura field', () => {
  const style = normalizeStyle({ avatarGear: 'ears' }, false)
  assert.equal(style.aura, 'glow')
  assert.ok(!('avatarGear' in style))
})

test('an old frame id is carried over to its replacement', () => {
  assert.equal(normalizeStyle({ avatarFrame: 'fire' }, false).avatarFrame, 'ember')
  assert.equal(normalizeStyle({ bannerEffect: 'scanlines' }, false).bannerEffect, 'crt')
})

test('owner-only legacy picks are dropped for everyone else', () => {
  assert.equal(normalizeStyle({ avatarGear: 'owner-wings' }, false).aura, 'none')
  assert.equal(normalizeStyle({ avatarGear: 'owner-wings' }, true).aura, 'owner-seraph')
  assert.equal(normalizeStyle({ avatarFrame: 'owner-corona' }, false).avatarFrame, 'none')
})

test('unknown ids fall back to the default and new ids are kept', () => {
  const style = normalizeStyle({ nameEffect: 'nope', accent: 'teal' }, false)
  assert.equal(style.nameEffect, 'none')
  assert.equal(style.accent, 'teal')
  assert.deepEqual(normalizeStyle(null, false), DEFAULT_STYLE)
})

test('exactly the round-only frames are marked round', () => {
  const round = group('avatarFrame').options.filter((option) => option.round).map((option) => option.id).sort()
  assert.deepEqual(round, ['aurora', 'ember', 'facet', 'heartbeat', 'hud', 'owner-corona', 'owner-sovereign', 'pulse', 'silk', 'starlight', 'vinyl', 'waveform'])
})

test('the server whitelist has exactly the same ids as the catalog', async () => {
  const { readFile } = await import('node:fs/promises')
  const source = await readFile(new URL('../backend/Vawes/Services/ProfileStyle.cs', import.meta.url), 'utf8')
  const fields = {
    avatarShape: 'AvatarShapes', avatarFrame: 'AvatarFrames', aura: 'Auras', bannerFrame: 'BannerFrames',
    bannerEffect: 'BannerEffects', nameEffect: 'NameEffects', accent: 'Accents', backdrop: 'Backdrops',
    avatarExtra: 'AvatarExtras',
  }
  for (const [key, field] of Object.entries(fields)) {
    const match = new RegExp(String.raw`HashSet<string> ${field} = new\(\)\s*\{([^}]*)\}`).exec(source)
    assert.ok(match, `ProfileStyle.cs has no ${field} set`)
    const serverIds = [...match[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort()
    const clientIds = group(key).options.map((option) => option.id).sort()
    assert.deepEqual(serverIds, clientIds, `${field} differs from the catalog`)
  }
})

test('the server carries over the same legacy ids', async () => {
  const { readFile } = await import('node:fs/promises')
  const source = await readFile(new URL('../backend/Vawes/Services/ProfileStyle.cs', import.meta.url), 'utf8')
  for (const [key, map] of Object.entries(LEGACY)) {
    for (const [oldId, newId] of Object.entries(map)) {
      assert.ok(source.includes(`["${oldId}"] = "${newId}"`), `server is missing ${key}: ${oldId} -> ${newId}`)
    }
  }
})

const DRAWN_TABS = ['avatar', 'banner', 'name', 'page']

test('every canvas option has a draw function', async () => {
  const { DRAW } = await import('../src/profile/canvas/index.js')
  for (const { key, tab, options } of GROUPS) {
    if (!DRAWN_TABS.includes(tab)) continue
    for (const option of options) {
      if (option.canvas) assert.equal(typeof DRAW[option.canvas], 'function', `${key}.${option.id} has no draw "${option.canvas}"`)
    }
  }
})

test('every avatar shape has one closed path', async () => {
  const { SHAPES, shapeMask } = await import('../src/profile/shapes.js')
  for (const { id } of group('avatarShape').options) {
    const d = SHAPES[id]
    assert.ok(typeof d === 'string' && d.startsWith('M') && d.endsWith('Z'), `${id} has no closed path`)
    assert.ok(shapeMask(id).startsWith('url("data:image/svg+xml,'), `${id} has no mask`)
  }
})

test('splitName keeps spaces as no-break spaces', async () => {
  const { splitName } = await import('../src/profile/splitName.js')
  assert.deepEqual(splitName('A b'), ['A', ' ', 'b'])
})

test('splitName splits by grapheme', async () => {
  const { splitName } = await import('../src/profile/splitName.js')
  assert.equal(splitName('é👍🏽x').length, 3)
  assert.equal(splitName('').length, 0)
})

test('profile.css styles every name effect, background and accent', async () => {
  const { readFile } = await import('node:fs/promises')
  const css = await readFile(new URL('../src/profile/profile.css', import.meta.url), 'utf8')
  for (const { id } of group('nameEffect').options) {
    if (id !== 'none') assert.ok(css.includes(`.pn[data-effect=${id}]`), `name effect ${id} has no CSS`)
  }
  for (const { id, canvas } of group('backdrop').options) {
    if (id !== 'none' && !canvas) assert.ok(css.includes(`.pg[data-backdrop=${id}]`), `background ${id} has no CSS`)
  }
  for (const { id, color } of group('accent').options) {
    assert.ok(css.includes(`[data-accent=${id}] { --pf-accent: ${color}; }`), `accent ${id} is not ${color} in profile.css`)
  }
})

test('avatar extras are the six dress-up pieces, off by default', () => {
  assert.equal(group('avatarExtra').tab, 'avatar')
  assert.deepEqual(group('avatarExtra').options.map((option) => option.id),
    ['none', 'cat-ears', 'headphones', 'santa-hat', 'bunny-ears', 'angel-halo', 'devil-horns'])
  for (const id of ['headphones', 'santa-hat', 'bunny-ears', 'angel-halo', 'devil-horns']) {
    assert.equal(normalizeStyle({ avatarExtra: id }, false).avatarExtra, id)
  }
  assert.ok(group('avatarExtra').options.find((option) => option.id === 'headphones').music, 'headphones pulse with the music')
  assert.equal(DEFAULT_STYLE.avatarExtra, 'none')
  assert.equal(normalizeStyle({ avatarExtra: 'cat-ears' }, false).avatarExtra, 'cat-ears')
  assert.equal(normalizeStyle({ avatarExtra: 'unicorn-horn' }, false).avatarExtra, 'none')
  assert.equal(normalizeStyle({}, false).avatarExtra, 'none')
})

test('profile.css draws every avatar extra', async () => {
  const { readFile } = await import('node:fs/promises')
  const css = await readFile(new URL('../src/profile/profile.css', import.meta.url), 'utf8')
  for (const { id } of group('avatarExtra').options) {
    if (id !== 'none') assert.ok(css.includes(`.pa[data-extra=${id}]`), `avatar extra ${id} has no CSS`)
  }
})
