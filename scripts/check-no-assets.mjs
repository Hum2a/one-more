#!/usr/bin/env node
/**
 * Fail when licensed art, models, audio or archives are tracked or staged.
 *
 * Allowlist — extend it only in ALLOW_PREFIXES, in a reviewed change:
 * - public/icons/  PWA icons shipped with the app (png, svg). Not character art.
 * - e2e/desktop.spec.ts-snapshots/  Playwright baselines from the keyless
 *   empty-frame build only. Never regenerate with licensed art present.
 *
 * Images (.webp, .png, .jpg, .jpeg, .gif, .svg, .avif, .ico, .bmp, .tga) are
 * forbidden outside that prefix. Model/archive extensions (.zip, .glb, .gltf,
 * .fbx) and audio extensions are forbidden everywhere, including the allowlist.
 * public/p5/** and .p5-cache/** are forbidden even when the extension is plain.
 *
 * Usage: npm run check:assets
 */

import { execFileSync } from 'node:child_process'
import { extname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Prefixes where non-model, non-audio images may be committed. */
export const ALLOW_PREFIXES = ['public/icons/', 'e2e/desktop.spec.ts-snapshots/']

const IMAGE_EXT = new Set(['.webp', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.avif', '.ico', '.bmp', '.tga'])
const MODEL_EXT = new Set(['.zip', '.glb', '.gltf', '.fbx'])
const AUDIO_EXT = new Set(['.mp3', '.wav', '.ogg', '.flac', '.m4a', '.aac', '.opus', '.aiff', '.aif', '.mid', '.midi'])

/**
 * @param {string} filePath repo-relative path
 * @returns {string | null} a reason when the path must not be committed
 */
export function violationReason(filePath) {
  const path = filePath.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '')
  if (path === 'public/p5' || path.startsWith('public/p5/')) {
    return 'public/p5 is licensed art output and must stay gitignored'
  }
  if (path === '.p5-cache' || path.startsWith('.p5-cache/')) {
    return '.p5-cache is a local extract cache and must stay gitignored'
  }
  const ext = extname(path).toLowerCase()
  if (MODEL_EXT.has(ext)) return `${ext} model or archive files are never committed`
  if (AUDIO_EXT.has(ext)) return `${ext} audio files are never committed`
  if (IMAGE_EXT.has(ext) && !ALLOW_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    return `${ext} image is outside the allowlist (${ALLOW_PREFIXES.join(', ')})`
  }
  return null
}

/**
 * @param {string[]} paths
 * @returns {{ path: string, reason: string }[]}
 */
export function findViolations(paths) {
  const violations = []
  for (const path of paths) {
    const reason = violationReason(path)
    if (reason) violations.push({ path, reason })
  }
  return violations
}

function gitNullPaths(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).split('\0').filter(Boolean)
}

/** Tracked files plus anything staged (added, copied, modified, renamed). */
export function trackedAndStagedPaths() {
  const tracked = gitNullPaths(['ls-files', '-z'])
  const staged = gitNullPaths(['diff', '--cached', '--name-only', '-z', '--diff-filter=ACMR'])
  return [...new Set([...tracked, ...staged])]
}

export function formatReport(violations) {
  if (violations.length === 0) return 'asset leak guard: tracked and staged files are clean.'
  const lines = [`asset leak guard: ${violations.length} forbidden file${violations.length === 1 ? '' : 's'}:`]
  for (const item of violations) lines.push(`  ${item.path} — ${item.reason}`)
  lines.push('Licensed art, models, audio and zips stay out of this repo. See ALLOW_PREFIXES in scripts/check-no-assets.mjs.')
  return lines.join('\n')
}

function main() {
  const violations = findViolations(trackedAndStagedPaths())
  const report = formatReport(violations)
  if (violations.length > 0) {
    console.error(report)
    process.exit(1)
  }
  console.log(report)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
