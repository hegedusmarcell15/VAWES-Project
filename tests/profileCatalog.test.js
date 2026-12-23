import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { DEFAULT_STYLE, GROUPS, normalizeStyle } from '../src/profile/catalog.js'
import { SHAPES, shapeMask } from '../src/profile/shapes.js'

const idsOf = (key) => GROUPS.find((item) => item.key === key).options.map((option) => option.id)
const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('only the chosen options are offered', () => {
  assert.deepEqual(idsOf('accent'), ['violet', 'blue', 'cyan', 'green', 'gold', 'orange', 'red', 'pink'])
  assert.deepEqual(idsOf('avatarShape'), ['circle', 'squircle', 'hexagon', 'flower', 'arch'])
  assert.deepEqual(idsOf('avatarFrame'), ['none', 'vinyl', 'waveform', 'tide', 'lumen', 'glass'])
  assert.deepEqual(idsOf('nameEffect'), ['none', 'gradient', 'gold', 'silver', 'neon', 'wave'])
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

test('kept choices survive and removed ones go back to the default', () => {
  const saved = { avatarShape: 'star', avatarFrame: 'vinyl', aura: 'nebula', bannerEffect: 'rain', nameEffect: 'glitch', accent: 'pink' }
  assert.deepEqual(normalizeStyle(saved), { ...DEFAULT_STYLE, avatarFrame: 'vinyl', accent: 'pink' })
  assert.deepEqual(normalizeStyle(null), DEFAULT_STYLE)
})

test('the server whitelist has exactly the same ids as the catalog', async () => {
  const source = await read('../backend/Vawes/Services/ProfileStyle.cs')
  const fields = { avatarShape: 'AvatarShapes', avatarFrame: 'AvatarFrames', nameEffect: 'NameEffects', accent: 'Accents' }
  for (const [key, field] of Object.entries(fields)) {
    const match = new RegExp(String.raw`HashSet<string> ${field} = new\(\)\s*\{([^}]*)\}`).exec(source)
    assert.ok(match, `ProfileStyle.cs has no ${field} set`)
    const serverIds = [...match[1].matchAll(/"([^"]+)"/g)].map((m) => m[1])
    assert.deepEqual(serverIds, idsOf(key), `${field} differs from the catalog`)
  }
})

test('every avatar shape has one closed path', () => {
  for (const id of idsOf('avatarShape')) {
    assert.ok(SHAPES[id]?.startsWith('M') && SHAPES[id].endsWith('Z'), `${id} has no closed path`)
    assert.ok(shapeMask(id).startsWith('url("data:image/svg+xml,'), `${id} has no mask`)
  }
})

test('profile.css styles every frame, name style and accent', async () => {
  const css = await read('../src/profile/profile.css')
  for (const id of idsOf('avatarFrame')) if (id !== 'none') assert.ok(css.includes(`.pa[data-frame=${id}]`), `frame ${id} has no CSS`)
  for (const id of idsOf('nameEffect')) if (id !== 'none') assert.ok(css.includes(`.pn[data-effect=${id}]`), `name style ${id} has no CSS`)
  for (const { id, color } of GROUPS.find((item) => item.key === 'accent').options) {
    assert.ok(css.includes(`[data-accent=${id}] { --pf-accent: ${color}; }`), `accent ${id} is not ${color} in profile.css`)
  }
})

test('people who prefer less motion get still styles', async () => {
  const css = await read('../src/profile/profile.css')
  const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
  assert.match(reduced, /\.pa[^}]*\.pn[^}]*animation: none !important/)
})
