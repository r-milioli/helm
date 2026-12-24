/**
 * Sobe a versão do Helm antes de gerar uma distribuição.
 *
 * Uso (em apps/desktop):
 *   node scripts/bump-version.mjs           # 0.1.0 -> 0.1.1
 *   node scripts/bump-version.mjs patch     # idem
 *   node scripts/bump-version.mjs minor     # 0.1.1 -> 0.2.0
 *   node scripts/bump-version.mjs major     # 0.2.0 -> 1.0.0
 *   node scripts/bump-version.mjs 0.3.0     # define a versão informada
 *
 * Atualiza package.json e package-lock.json. O electron-builder usa essa
 * versão no nome do instalador (Helm-x.y.z-setup-x64.exe), então cada dist
 * gera arquivos novos em vez de sobrescrever a distribuição anterior.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const packagePath = path.join(rootDir, 'package.json')
const lockPath = path.join(rootDir, 'package-lock.json')

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf-8'))
}

function writeJson(file, data) {
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf-8')
}

function parseSemver(value) {
  const match = String(value || '').trim().match(SEMVER)
  if (!match) return null
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  }
}

function formatSemver(parts) {
  return `${parts.major}.${parts.minor}.${parts.patch}`
}

function nextVersion(current, bump) {
  const parsed = parseSemver(current)
  if (!parsed) {
    throw new Error(`Versão atual inválida: ${current}`)
  }

  const requested = String(bump || 'patch').trim()
  if (SEMVER.test(requested)) return requested

  if (requested === 'major') {
    return formatSemver({ major: parsed.major + 1, minor: 0, patch: 0 })
  }
  if (requested === 'minor') {
    return formatSemver({ major: parsed.major, minor: parsed.minor + 1, patch: 0 })
  }
  if (requested === 'patch' || requested === '') {
    return formatSemver({ major: parsed.major, minor: parsed.minor, patch: parsed.patch + 1 })
  }

  throw new Error(
    `Argumento inválido: ${requested}. Use patch, minor, major ou uma versão no formato x.y.z.`,
  )
}

const pkg = readJson(packagePath)
const current = String(pkg.version || '').trim()
const next = nextVersion(current, process.argv[2])

if (next === current) {
  console.log(`[bump-version] a versão já é ${current}`)
  process.exit(0)
}

pkg.version = next
writeJson(packagePath, pkg)

if (fs.existsSync(lockPath)) {
  const lock = readJson(lockPath)
  lock.version = next
  if (lock.packages && lock.packages['']) {
    lock.packages[''].version = next
  }
  writeJson(lockPath, lock)
}

console.log(`[bump-version] ${current} -> ${next}`)
console.log(`[bump-version] próximo dist: Helm-${next}-setup-x64.exe e Helm-${next}-portable-x64.exe`)
