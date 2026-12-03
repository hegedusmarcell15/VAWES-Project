import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GIVEN_TAGS, MAX_SHOWN, TAGS, normalizeTags, shownTags, tagOf } from '../src/profile/tags.js'
import { normalizeStyle } from '../src/profile/catalog.js'

const serverList = (source, field) => {
  const match = new RegExp(String.raw`IReadOnlyList<string> ${field} =\s*\[([^\]]*)\]`).exec(source)
  assert.ok(match, `ProfileTags.cs has no ${field} list`)
  return [...match[1].matchAll(/"([^"]+)"/g)].map((m) => m[1])
}

test('tag ids match the server, in rank order', async () => {
  const source = await readFile(new URL('../backend/Vawes/Services/ProfileTags.cs', import.meta.url), 'utf8')
  assert.deepEqual(serverList(source, 'All'), TAGS.map((tag) => tag.id))
  assert.deepEqual(serverList(source, 'Given'), GIVEN_TAGS)
  assert.match(source, new RegExp(`MaxShown = ${MAX_SHOWN};`))
})

test('every tag has three labels and a glyph; every earned tag has three hints', () => {
  for (const tag of TAGS) {
    assert.ok(['role', 'given', 'earned'].includes(tag.kind), `${tag.id} has kind ${tag.kind}`)
    assert.ok(Array.isArray(tag.glyph) && tag.glyph.length > 0, `${tag.id} has no glyph`)
    assert.ok(Number.isInteger(tag.bits) && tag.bits >= 0, `${tag.id} has no bit count`)
    for (const language of ['hu', 'en', 'zh']) {
      assert.ok(tag.label?.[language]?.trim(), `${tag.id} is missing its ${language} label`)
      if (tag.kind === 'earned') assert.ok(tag.hint?.[language]?.trim(), `${tag.id} is missing its ${language} hint`)
    }
  }
  assert.equal(tagOf('vip').kind, 'given')
  assert.equal(tagOf('nope'), undefined)
})

test('automatic shows the top 3 by rank', () => {
  assert.deepEqual(shownTags(['repeat', 'owner', 'vip', 'early'], { tags: null, showOwnerTag: true }), ['owner', 'vip', 'early'])
})

test('the old switch hides OWNER from the automatic pick', () => {
  assert.deepEqual(shownTags(['owner', 'vip'], { tags: null, showOwnerTag: false }), ['vip'])
})

test('a pick keeps its order and drops tags you lost', () => {
  assert.deepEqual(shownTags(['vip', 'curator'], { tags: ['curator', 'early', 'vip'] }), ['curator', 'vip'])
})

test('an empty pick shows nothing, and a pick beats the old switch', () => {
  assert.deepEqual(shownTags(['vip'], { tags: [] }), [])
  assert.deepEqual(shownTags(['owner'], { tags: ['owner'], showOwnerTag: false }), ['owner'])
})

test('normalizeTags cleans a pick', () => {
  assert.equal(normalizeTags(null), null)
  assert.equal(normalizeTags('vip'), null)
  assert.deepEqual(normalizeTags(['vip', 'vip', 'nope', 'early', 'curator', 'repeat']), ['vip', 'early', 'curator'])
})

test('normalizeStyle keeps the tag pick', () => {
  assert.deepEqual(normalizeStyle({ tags: ['vip'] }, false).tags, ['vip'])
  assert.equal(normalizeStyle({}, false).tags, null)
})

test('profile.css styles every tag and stills them for reduced motion', async () => {
  const css = await readFile(new URL('../src/profile/profile.css', import.meta.url), 'utf8')
  for (const { id } of TAGS) assert.ok(css.includes(`.ptag[data-tag=${id}]`), `tag ${id} has no CSS`)
  const reduced = css.split('@media (prefers-reduced-motion: reduce)').slice(1).join('')
  assert.ok(reduced.includes('.ptag'), 'reduced motion does not still the tags')
})
