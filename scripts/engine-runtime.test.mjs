import { build } from 'esbuild'
import { readdirSync, readFileSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import { describe, expect, it } from 'vitest'
import { applyAction, createBattle } from '../src/engine/index.ts'

const engineDir = new URL('../src/engine/', import.meta.url).pathname

describe('engine boundary', () => {
  it('imports in Node with no DOM, and source stays off React and browser APIs', () => {
    expect(globalThis.window).toBeUndefined()
    expect(globalThis.document).toBeUndefined()
    expect(globalThis.localStorage).toBeUndefined()
    const state = createBattle({ partyIds: ['joker', 'skull', 'panther', 'mona'], enemyIds: ['slime'], seed: 4 })
    state.activeUid = state.party[0].uid
    state.phase = 'player'
    state.queue = [state.party[0].uid, ...state.enemies.map((enemy) => enemy.uid)]
    state.queueIndex = 0
    const next = applyAction(state, { type: 'guard' })
    expect(next.state.party[0].guarding).toBe(true)

    const files = readdirSync(engineDir).filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
    expect(files.length).toBeGreaterThan(5)
    for (const name of files) {
      const source = readFileSync(join(engineDir, name), 'utf8')
      expect(source, name).not.toMatch(/from\s+['"]react(?:-dom)?['"]/)
      expect(source, name).not.toMatch(/from\s+['"][^'"]*\/lib\//)
      expect(source, name).not.toMatch(/from\s+['"][^'"]*\/components\//)
      expect(source, name).not.toMatch(/\b(localStorage|sessionStorage|document|window|navigator|Date|performance)\b/)
      expect(source, name).not.toMatch(/Math\.random/)
      expect(source, name).not.toMatch(/toLocaleString/)
    }
  })

  it('runs the bundled module in a worker thread with no DOM shim', async () => {
    const bundled = await build({
      entryPoints: [join(engineDir, 'index.ts')],
      bundle: true,
      platform: 'neutral',
      format: 'esm',
      write: false,
      logLevel: 'silent',
    })
    const dir = mkdtempSync(join(tmpdir(), 'engine-worker-'))
    writeFileSync(join(dir, 'engine.mjs'), bundled.outputFiles[0].text)
    writeFileSync(join(dir, 'smoke.mjs'), `
      import { parentPort } from 'node:worker_threads'
      import { applyAction, createBattle } from './engine.mjs'
      const state = createBattle({ partyIds: ['joker'], enemyIds: ['slime'], seed: 9 })
      const next = applyAction(state, { type: 'guard' })
      parentPort.postMessage({
        window: typeof globalThis.window,
        document: typeof globalThis.document,
        localStorage: typeof globalThis.localStorage,
        guarding: next.state.party[0].guarding,
      })
    `)
    const worker = new Worker(join(dir, 'smoke.mjs'))
    const message = await new Promise((resolve, reject) => {
      worker.once('message', resolve)
      worker.once('error', reject)
    })
    expect(message.window).toBe('undefined')
    expect(message.document).toBe('undefined')
    expect(message.localStorage).toBe('undefined')
    expect(message.guarding).toBe(true)
  })
})
