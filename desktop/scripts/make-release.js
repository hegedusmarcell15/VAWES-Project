// Collects the finished installer and writes latest.json, which tells the installed apps
// about the new version. It only fills desktop/release: uploading is a separate step.
//
// Before this: npm run build (see README.md).
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = (path) => fileURLToPath(new URL(path, import.meta.url))
const { version } = JSON.parse(readFileSync(here('../package.json'), 'utf8'))
const installer = `VAWES_${version}_x64-setup.exe`
const built = here(`../src-tauri/target/release/bundle/nsis/${installer}`)

const notes = JSON.parse(readFileSync(here('../update-notes.json'), 'utf8'))
if (notes.version !== version) {
  console.error(`update-notes.json is about ${notes.version}, but the app is ${version}. Write the new notes first.`)
  process.exit(1)
}
const { title, intro, features } = notes

mkdirSync(here('../release'), { recursive: true })
copyFileSync(built, here(`../release/${installer}`))
writeFileSync(here('../release/latest.json'), `${JSON.stringify({
  version,
  notes: JSON.stringify({ title, intro, features }),
  pub_date: new Date().toISOString(),
  platforms: {
    'windows-x86_64': {
      signature: readFileSync(`${built}.sig`, 'utf8').trim(),
      url: `https://api.vawes.app/api/desktop/files/${installer}`,
    },
  },
}, null, 2)}\n`)
console.log(`Ready: desktop/release/${installer} and latest.json`)
