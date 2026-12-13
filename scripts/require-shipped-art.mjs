/**
 * Refuse to deploy a build whose art index still has empty slots.
 * Reads only the generated TypeScript index — never the licence key.
 */

import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const INDEX = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'src', 'game', 'p5AssetIndex.generated.ts')

/** Only the art index counts. Persona names mapped to null are manifest gaps, not missing downloads. */
export function indexBlock(source) {
  const start = source.indexOf('export const P5_ART_INDEX')
  const end = source.indexOf('export const P5_ART_AVAILABLE')
  if (start < 0 || end < start) return source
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

function main() {
  const source = readFileSync(INDEX, 'utf8')
  const { empty, filled } = shippedArtStatus(source)
  if (empty > 0 || filled === 0) {
    console.error(
      `persona5-assets: refusing to deploy with ${empty} empty art slot${empty === 1 ? '' : 's'}. ` +
        'Set P5_ASSETS_KEY and rebuild so every slot points at a pulled WebP file.',
    )
    process.exit(1)
  }
  console.log(`persona5-assets: ${filled} art slots are ready to ship.`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main()
