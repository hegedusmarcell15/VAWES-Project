import test from 'node:test'
import assert from 'node:assert/strict'
import { formatMegabytes, parseUpdateNotes } from '../src/desktop/updateNotes.js'

test('structured notes keep title, intro and features', () => {
  const notes = JSON.stringify({
    title: { hu: 'VAWES Desktop 1.7', en: 'VAWES Desktop 1.7' },
    intro: 'Rövid leírás',
    features: [{ icon: 'music', title: { hu: 'Új', en: 'New' }, text: { hu: 'Szöveg', en: 'Text' } }],
  })
  const parsed = parseUpdateNotes(notes)
  assert.equal(parsed.title.hu, 'VAWES Desktop 1.7')
  assert.equal(parsed.intro.en, 'Rövid leírás')
  assert.equal(parsed.features[0].icon, 'music')
  assert.equal(parsed.features[0].text.en, 'Text')
})

test('unknown icons fall back and empty items are dropped', () => {
  const parsed = parseUpdateNotes(JSON.stringify({ features: [{ icon: 'rocket', title: 'A' }, {}] }))
  assert.equal(parsed.features.length, 1)
  assert.equal(parsed.features[0].icon, 'sparkle')
})

test('plain text notes become a list', () => {
  const parsed = parseUpdateNotes('Javítások:\n- Gyorsabb indulás\n- Discord fix')
  assert.equal(parsed.intro.hu, 'Javítások:')
  assert.deepEqual(parsed.features.map((item) => item.title.hu), ['Gyorsabb indulás', 'Discord fix'])
})

test('no notes is an empty changelog', () => {
  assert.deepEqual(parseUpdateNotes(null).features, [])
})

test('sizes read in megabytes', () => {
  assert.equal(formatMegabytes(3_400_000), '3.2 MB')
})
