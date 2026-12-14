import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { findViolations, formatReport, violationReason } from './check-no-assets.mjs'

const script = new URL('./check-no-assets.mjs', import.meta.url)

describe('asset leak guard', () => {
  it('allows PWA icons and ordinary source files', () => {
    expect(violationReason('public/icons/icon-192.png')).toBeNull()
    expect(violationReason('public/icons/icon-512.png')).toBeNull()
    expect(violationReason('public/icons/icon.svg')).toBeNull()
    expect(violationReason('src/game/engine.ts')).toBeNull()
    expect(violationReason('README.md')).toBeNull()
    expect(findViolations(['public/icons/icon.svg', 'src/App.tsx'])).toEqual([])
  })

  it('denies licensed output, archives, models, audio and images outside the allowlist', () => {
    const denied = [
      'public/p5/opt/party-joker-sprite.webp',
      '.p5-cache/raw/foo.zip',
      'assets/hero.glb',
      'assets/hero.gltf',
      'assets/hero.fbx',
      'packs/models.zip',
      'audio/hit.mp3',
      'audio/hit.wav',
      'audio/hit.ogg',
      'public/hero.png',
      'public/hero.jpg',
      'public/hero.jpeg',
      'src/assets/face.webp',
    ]
    for (const path of denied) {
      expect(violationReason(path), path).toBeTruthy()
    }
    expect(violationReason('public/icons/smuggled.mp3')).toMatch(/audio/)
    expect(violationReason('public/icons/smuggled.zip')).toMatch(/archive/)
    const violations = findViolations(denied)
    expect(violations).toHaveLength(denied.length)
    expect(formatReport(violations)).toMatch(/forbidden file/)
    expect(formatReport([])).toMatch(/clean/)
  })

  it('exits 1 when a forbidden file is staged, and 0 for an allowlisted icon', () => {
    const root = mkdtempSync(join(tmpdir(), 'asset-guard-'))
    execFileSync('git', ['init', '-b', 'main'], { cwd: root, stdio: 'pipe' })
    mkdirSync(join(root, 'public', 'icons'), { recursive: true })
    mkdirSync(join(root, 'public', 'p5'), { recursive: true })
    writeFileSync(join(root, 'public', 'icons', 'icon.png'), 'icon')
    writeFileSync(join(root, 'README.md'), 'notes')
    execFileSync('git', ['add', 'public/icons/icon.png', 'README.md'], { cwd: root, stdio: 'pipe' })
    const clean = spawnSync(process.execPath, [script.pathname], { cwd: root, encoding: 'utf8' })
    expect(clean.status).toBe(0)
    expect(clean.stdout).toMatch(/clean/)

    writeFileSync(join(root, 'public', 'p5', 'leak.webp'), 'not-art')
    writeFileSync(join(root, 'theme.mp3'), 'not-audio')
    execFileSync('git', ['add', 'public/p5/leak.webp', 'theme.mp3'], { cwd: root, stdio: 'pipe' })
    const dirty = spawnSync(process.execPath, [script.pathname], { cwd: root, encoding: 'utf8' })
    expect(dirty.status).toBe(1)
    expect(dirty.stderr).toMatch(/public\/p5\/leak\.webp/)
    expect(dirty.stderr).toMatch(/theme\.mp3/)
    expect(dirty.stderr).toMatch(/forbidden file/)
  })

  it('passes on this repository', () => {
    const result = spawnSync(process.execPath, [script.pathname], { encoding: 'utf8' })
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toMatch(/clean/)
  })
})
