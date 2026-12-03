import test from 'node:test'
import assert from 'node:assert/strict'
import { APP_VERSION, LATEST_RELEASE, RELEASES, compareVersions, releaseToShow } from '../src/changelog.js'
import { readFileSync } from 'node:fs'

test('compareVersions orders by major, minor, then patch', () => {
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0)
  assert.equal(compareVersions('1.0.0', '1.0.1'), -1)
  assert.equal(compareVersions('1.2.0', '1.10.0'), -1)
  assert.equal(compareVersions('2.0.0', '1.99.99'), 1)
})

test('missing or malformed versions count as 0.0.0', () => {
  assert.equal(compareVersions(null, '0.0.0'), 0)
  assert.equal(compareVersions('garbage', '1.0.0'), -1)
})

test('releaseToShow shows the newest release until it has been seen', () => {
  assert.equal(releaseToShow(null), LATEST_RELEASE)
  assert.equal(releaseToShow('0.4.0'), LATEST_RELEASE)
  assert.equal(releaseToShow(LATEST_RELEASE.version), null)
  // Patch releases after it don't bring the popup back.
  assert.equal(releaseToShow('9.9.9'), null)
})

test('the app version is at least the newest release and matches package.json', () => {
  assert.ok(compareVersions(APP_VERSION, LATEST_RELEASE.version) >= 0)
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.version, APP_VERSION)
})

test('releases are newest first and every text has all three languages', () => {
  for (let index = 1; index < RELEASES.length; index += 1) {
    assert.equal(compareVersions(RELEASES[index - 1].version, RELEASES[index].version), 1)
  }
  for (const release of RELEASES) {
    const texts = [release.title, release.intro, ...release.features.flatMap((f) => [f.title, f.text])]
    for (const text of texts) for (const lang of ['hu', 'en', 'zh']) assert.ok(text[lang], `${release.version} missing ${lang}`)
  }
})
