/**
 * Refuse to deploy a build whose art index still has empty slots.
 * Reads only the generated TypeScript index — never the licence key.
 */

import { readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const INDEX = join(ROOT, 'src', 'game', 'p5AssetIndex.generated.ts')
const DIST = join(ROOT, 'dist')

/** Only the art index counts. Persona names mapped to null are manifest gaps, not missing downloads. */
export function indexBlock(source) {
  const start = source.indexOf('export const P5_ART_INDEX')
  const end = source.indexOf('export const P5_ART_AVAILABLE')
  if (start < 0 || end < start) {
    throw new Error('persona5-assets: art index is missing P5_ART_INDEX or P5_ART_AVAILABLE, so it cannot be checked.')
  }
  return source.slice(start, end)
}

/** @param {string} source */
export function nullSlotCount(source) {
  return [...indexBlock(source).matchAll(/: null,/g)].length
}

/** @param {string} source */
export function shippedArtStatus(source) {
  const block = indexBlock(source)
  const empty = [...block.matchAll(/: null,/g)].length
  const filled = [...block.matchAll(/: 'p5\//g)].length
  return { empty, filled }
}

/** Public paths quoted inside the art index. */
export function quotedArtPaths(source) {
  return [...indexBlock(source).matchAll(/: '([^']+)'/g)].map((match) => match[1])
}

/** @param {string[]} paths @param {(relativePath: string) => boolean} fileExists */
export function missingArtFiles(paths, fileExists) {
  return paths.filter((relativePath) => !fileExists(relativePath))
}

/** True only for a regular file. A directory or a missing path does not count. */
export function isRegularFile(absolutePath) {
  try {
    return statSync(absolutePath).isFile()
  } catch {
    return false
  }
}

function main() {
  const source = readFileSync(INDEX, 'utf8')
  let status
  try {
    status = shippedArtStatus(source)
  } catch (err) {
    console.error(err && err.message ? err.message : err)
    process.exit(1)
  }
  const { empty, filled } = status
  if (empty > 0 || filled === 0) {
    console.error(
      `persona5-assets: refusing to deploy with ${empty} empty art slot${empty === 1 ? '' : 's'}. ` +
        'Set P5_ASSETS_KEY and rebuild so every slot points at a pulled WebP file.',
    )
    process.exit(1)
  }
  const missing = missingArtFiles(quotedArtPaths(source), (relativePath) => isRegularFile(join(DIST, relativePath)))
  if (missing.length > 0) {
    console.error(
      `persona5-assets: ${missing.length} art file${missing.length === 1 ? '' : 's'} named by the index ${missing.length === 1 ? 'is' : 'are'} missing from dist/. ` +
        'Rebuild with P5_ASSETS_KEY before deploying.',
    )
    process.exit(1)
  }
  console.log(`persona5-assets: ${filled} art slots are present in dist/ and ready to ship.`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main()
