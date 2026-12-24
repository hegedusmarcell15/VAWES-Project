// Builds the website for the desktop app into desktop/site.
import { spawnSync } from 'node:child_process'
import { copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const projectFolder = fileURLToPath(new URL('../../', import.meta.url))
const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url))

const result = spawnSync(process.execPath, [vite, 'build', '--outDir', 'desktop/site', '--emptyOutDir'], {
  cwd: projectFolder,
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_DESKTOP: '1',
    VITE_BASE_PATH: '',
    VITE_API_BASE_URL: 'https://api.vawes.app/api',
    VITE_PUBLIC_ORIGIN: 'https://vawes.app',
  },
})
if (result.status === 0) {
  copyFileSync(new URL('../card.html', import.meta.url), new URL('../site/card.html', import.meta.url))
}
process.exit(result.status ?? 1)
