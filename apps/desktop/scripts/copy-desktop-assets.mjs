import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(rootDir, 'dist-electron')

const copies = [
  ['electron/splash.html', 'splash.html'],
  ['src/assets/helm-logo.png', 'helm-logo.png'],
  ['build/icon.ico', 'icon.ico'],
  ['build/icon.png', 'icon.png'],
]

fs.mkdirSync(outDir, { recursive: true })

for (const [from, to] of copies) {
  const src = path.join(rootDir, from)
  if (!fs.existsSync(src)) {
    console.warn(`[copy-desktop-assets] ausente: ${from}`)
    continue
  }
  fs.copyFileSync(src, path.join(outDir, to))
}

console.log('[copy-desktop-assets] splash e ícones copiados para dist-electron')
