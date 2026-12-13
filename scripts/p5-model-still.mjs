/**
 * Turn a licensed model zip into a still from a real file inside it.
 * Never draws a character. Prefers preview/albedo images already in the zip.
 */

import { createRequire } from 'node:module'
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { dirname, extname, join } from 'node:path'

const require = createRequire(import.meta.url)
const { extractZip, readZipEntries } = require(join(dirname(require.resolve('@hum2a/persona5-assets/package.json')), 'lib', 'zip.js'))

export const MAX_ZIP_ENTRIES = 400
export const MAX_UNCOMPRESSED_BYTES = 80 * 1024 * 1024

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.tif', '.tiff', '.tga', '.bmp', '.gif'])
const SKIP_RE = /(?:^|[^a-z])(normal|nrm|norm|spec|sph|spa|rough|metal|emiss|glow|ao|bump|disp|height|shadowmap|lightmap|uvlayout)(?:[^a-z]|$)/i
const PREFER_RE = /preview|render|thumb|albedo|diffuse|base.?col|_alb|_col|_d(?:iff)?(?:[^a-z]|$)|color/i

export function normalizeName(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** @param {string} dir */
export function listImageFiles(dir) {
  /** @type {string[]} */
  const found = []
  if (!existsSync(dir)) return found
  const walk = (current) => {
    for (const name of readdirSync(current)) {
      const full = join(current, name)
      const st = statSync(full)
      if (st.isDirectory()) {
        walk(full)
        continue
      }
      if (IMAGE_EXT.has(extname(name).toLowerCase())) found.push(full)
    }
  }
  walk(dir)
  return found
}

/** @param {string} filePath */
export function scoreStillPath(filePath, hintName = '') {
  const base = filePath.split(/[/\\]/).pop() || ''
  let score = 10
  if (SKIP_RE.test(base)) score = 1
  if (PREFER_RE.test(base)) score += 80
  const hint = normalizeName(hintName)
  if (hint && normalizeName(filePath).includes(hint)) score += 40
  try {
    score += Math.min(20, Math.log10(Math.max(statSync(filePath).size, 1)))
  } catch { /* ignore */ }
  return score
}

/**
 * @param {string[]} files
 * @param {string} [hintName]
 */
export function pickStillFromFiles(files, hintName = '') {
  if (files.length === 0) return null
  const ranked = [...files]
  ranked.sort((a, b) => {
    const diff = scoreStillPath(b, hintName) - scoreStillPath(a, hintName)
    if (diff !== 0) return diff
    try {
      return statSync(b).size - statSync(a).size
    } catch {
      return 0
    }
  })
  return ranked[0]
}

/**
 * Pick the most useful real image in an extracted model folder.
 * @param {string} root
 * @param {string} [hintName]
 */
export function pickStillFile(root, hintName = '') {
  return pickStillFromFiles(listImageFiles(root), hintName)
}

/** Refuse a zip that would expand into too many files or too many bytes. */
export function assertZipBounds(zipPath) {
  const entries = readZipEntries(readFileSync(zipPath))
  if (entries.length > MAX_ZIP_ENTRIES) {
    throw new Error(`zip has ${entries.length} entries; refusing to extract more than ${MAX_ZIP_ENTRIES}`)
  }
  let uncompressed = 0
  for (const entry of entries) {
    uncompressed += Number(entry.uncompSize) || 0
    if (uncompressed > MAX_UNCOMPRESSED_BYTES) {
      throw new Error(`zip would expand past ${MAX_UNCOMPRESSED_BYTES} bytes`)
    }
  }
  return entries
}

/** @param {string} zipPath @param {string} destDir */
export function extractModelZip(zipPath, destDir) {
  assertZipBounds(zipPath)
  if (existsSync(destDir)) rmSync(destDir, { recursive: true, force: true })
  extractZip(zipPath, destDir)
  return destDir
}

/** @param {string} zipPath @param {string} destDir @param {string} [hintName] */
export function stillFromModelZip(zipPath, destDir, hintName = '') {
  extractModelZip(zipPath, destDir)
  return pickStillFile(destDir, hintName)
}

/** Ranked real images inside a zip, best first. */
export function stillCandidatesFromModelZip(zipPath, destDir, hintName = '') {
  extractModelZip(zipPath, destDir)
  const files = listImageFiles(destDir)
  if (files.length === 0) return []
  return [...files].sort((a, b) => scoreStillPath(b, hintName) - scoreStillPath(a, hintName))
}
