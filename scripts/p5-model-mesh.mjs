/**
 * Find a real mesh or albedo texture already inside a licensed model zip.
 * Never generates geometry or draws a character.
 */

import { existsSync, readdirSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { extractModelZip } from './p5-model-still.mjs'

export const MESH_EXTS = new Set(['.glb', '.gltf'])
export const TEXTURE_IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.tga', '.bmp'])
const SKIP_TEX = /(?:^|[^a-z])(normal|nrm|norm|spec|sph|spa|rough|metal|emiss|glow|ao|bump|disp|height|shadowmap|lightmap|uvlayout)(?:[^a-z]|$)/i
const PREFER_TEX = /albedo|diffuse|base.?col|_alb|_col|_d(?:iff)?(?:[^a-z]|$)|color|preview/i

/** @param {string} dir */
export function listFilesByExt(dir, exts) {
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
      if (exts.has(extname(name).toLowerCase())) found.push(full)
    }
  }
  walk(dir)
  return found
}

/** Prefer a packed glb over a sidecar gltf. */
export function pickMeshFile(files) {
  if (!files.length) return null
  const ranked = [...files]
  ranked.sort((a, b) => {
    const ae = extname(a).toLowerCase()
    const be = extname(b).toLowerCase()
    if (ae === '.glb' && be !== '.glb') return -1
    if (be === '.glb' && ae !== '.glb') return 1
    try {
      return statSync(b).size - statSync(a).size
    } catch {
      return 0
    }
  })
  return ranked[0]
}

/** Ranked albedo-like images, best first. */
export function pickTextureFiles(files, limit = 4) {
  const usable = files.filter((file) => !SKIP_TEX.test(file.split(/[/\\]/).pop() || ''))
  const ranked = [...(usable.length ? usable : files)]
  ranked.sort((a, b) => {
    const an = PREFER_TEX.test(a.split(/[/\\]/).pop() || '') ? 1 : 0
    const bn = PREFER_TEX.test(b.split(/[/\\]/).pop() || '') ? 1 : 0
    if (an !== bn) return bn - an
    try {
      return statSync(b).size - statSync(a).size
    } catch {
      return 0
    }
  })
  return ranked.slice(0, limit)
}

/** @param {string} zipPath @param {string} destDir */
export function meshFromModelZip(zipPath, destDir) {
  extractModelZip(zipPath, destDir)
  return pickMeshFile(listFilesByExt(destDir, MESH_EXTS))
}

/** @param {string} zipPath @param {string} destDir */
export function texturesFromModelZip(zipPath, destDir) {
  extractModelZip(zipPath, destDir)
  return pickTextureFiles(listFilesByExt(destDir, TEXTURE_IMAGE_EXT))
}
