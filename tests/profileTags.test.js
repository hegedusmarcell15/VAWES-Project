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

// WCAG relative luminance and contrast, for checking each label against every colour in its pill.
const fullHex = (hex) => (hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex)
const luminance = (short) => {
  const hex = fullHex(short)
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

test('every new tag label is readable on every colour of its pill', async () => {
  const css = await readFile(new URL('../src/profile/profile.css', import.meta.url), 'utf8')
  // OWNER keeps its original look; ARTIST's lettering is a gradient of its own (checked by eye).
  const unreadable = []
  for (const { id } of TAGS.filter((tag) => !['owner', 'artist'].includes(tag.id))) {
    const rule = new RegExp(String.raw`\.ptag\[data-tag=${id}\]\{([^}]*)\}`).exec(css)?.[1]
    assert.ok(rule, `no rule for ${id}`)
    const ink = /(?:^|;)color:(#[0-9a-f]{6}|#[0-9a-f]{3})\b/i.exec(rule)?.[1]
    const background = /background:([^;]*)/.exec(rule)?.[1] ?? ''
    const stops = background.match(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi) ?? []
    assert.ok(ink && stops.length, `${id} has no solid label colour or pill colours`)
    for (const stop of stops) {
      if (contrast(ink, stop) < 4.5) unreadable.push(`${id}: ${ink} on ${stop} is ${contrast(ink, stop).toFixed(2)}:1`)
    }
  }
  assert.deepEqual(unreadable, [])
})
