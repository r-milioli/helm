import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import electron from 'vite-plugin-electron/simple'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

function copyDesktopAssets(): Plugin {
  const copy = () => {
    const outDir = path.resolve(rootDir, 'dist-electron')
    fs.mkdirSync(outDir, { recursive: true })
    const copies = [
      ['electron/splash.html', 'splash.html'],
      ['src/assets/helm-logo.png', 'helm-logo.png'],
      ['build/icon.ico', 'icon.ico'],
      ['build/icon.png', 'icon.png'],
    ] as const
    for (const [from, to] of copies) {
      const src = path.resolve(rootDir, from)
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(outDir, to))
    }
  }

  return {
    name: 'copy-desktop-assets',
    buildStart: copy,
    closeBundle: copy,
  }
}

export default defineConfig({
  base: './',
  plugins: [
    copyDesktopAssets(),
    react(),
    electron({
      main: {
        entry: 'electron/main.ts',
        vite: {
          build: {
            outDir: 'dist-electron',
            rollupOptions: {
              external: ['electron', /^node:/],
            },
          },
        },
      },
      preload: {
        input: 'electron/preload.ts',
        vite: {
          build: {
            outDir: 'dist-electron',
            lib: {
              entry: 'electron/preload.ts',
              formats: ['cjs'],
            },
            rollupOptions: {
              external: ['electron'],
              output: {
                entryFileNames: 'preload.cjs',
                format: 'cjs',
              },
            },
          },
        },
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(rootDir, 'src'),
    },
  },
  server: {
    port: 5173,
  },
})
