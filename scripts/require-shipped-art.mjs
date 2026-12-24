/**
 * Refuse to deploy a build whose required art index still has empty slots,
 * or whose filled optional (mesh/audio/texture) paths are missing from dist/.
 * Reads only the generated TypeScript index — never the licence key.
 */

import { readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const INDEX = join(ROOT, 'src', 'game', 'p5AssetIndex.generated.ts')
const DIST = join(ROOT, 'dist')

const OPTIONAL_INDEXES = [
  { start: 'export const P5_MESH_INDEX', end: 'export const P5_MESH_AVAILABLE', label: 'mesh' },
  { start: 'export const P5_AUDIO_INDEX', end: 'export const P5_AUDIO_AVAILABLE', label: 'audio' },
  { start: 'export const P5_TEXTURE_INDEX', end: 'export const P5_TEXTURE_AVAILABLE', label: 'texture' },
]

/** A named const block. Persona names mapped to null are manifest gaps, not missing downloads. */
export function namedIndexBlock(source, startMarker, endMarker, label = 'art') {
  const start = source.indexOf(startMarker)
  const end = source.indexOf(endMarker)
  if (start < 0 || end < start) {
    throw new Error(`persona5-assets: ${label} index is missing ${startMarker} or ${endMarker}, so it cannot be checked.`)
  }
  return source.slice(start, end)
}

/** Only the art index counts as required. */
export function indexBlock(source) {
  return namedIndexBlock(source, 'export const P5_ART_INDEX', 'export const P5_ART_AVAILABLE', 'art')
}

/** Optional category blocks. Missing markers mean the generated file is too old. */
export function optionalIndexBlocks(source) {
  return OPTIONAL_INDEXES.map((entry) => ({
    label: entry.label,
    block: namedIndexBlock(source, entry.start, entry.end, entry.label),
  }))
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

/** Public paths quoted inside one index block. */
export function quotedPathsIn(block) {
  return [...block.matchAll(/: '([^']+)'/g)].map((match) => match[1])
}

/** Public paths quoted inside the art index. */
export function quotedArtPaths(source) {
  return quotedPathsIn(indexBlock(source))
}

/** Filled optional slots (mesh, audio, texture). Empty optional slots are allowed. */
export function quotedOptionalPaths(source) {
  return optionalIndexBlocks(source).flatMap((entry) => quotedPathsIn(entry.block))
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
  const missingArt = missingArtFiles(quotedArtPaths(source), (relativePath) => isRegularFile(join(DIST, relativePath)))
  if (missingArt.length > 0) {
    console.error(
      `persona5-assets: ${missingArt.length} art file${missingArt.length === 1 ? '' : 's'} named by the index ${missingArt.length === 1 ? 'is' : 'are'} missing from dist/. ` +
        'Rebuild with P5_ASSETS_KEY before deploying.',
    )
    process.exit(1)
  }
  let optionalPaths
  try {
    optionalPaths = quotedOptionalPaths(source)
  } catch (err) {
    console.error(err && err.message ? err.message : err)
    process.exit(1)
  }
  const missingOptional = missingArtFiles(optionalPaths, (relativePath) => isRegularFile(join(DIST, relativePath)))
  if (missingOptional.length > 0) {
    console.error(
      `persona5-assets: ${missingOptional.length} optional mesh/audio/texture file${missingOptional.length === 1 ? '' : 's'} named by the index ${missingOptional.length === 1 ? 'is' : 'are'} missing from dist/.`,
    )
    process.exit(1)
  }
  console.log(
    `persona5-assets: ${filled} art slots are present in dist/ and ready to ship` +
      (optionalPaths.length ? ` (${optionalPaths.length} optional filled slots checked)` : ' (optional mesh/audio/texture slots empty is allowed)'),
  )
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main()
