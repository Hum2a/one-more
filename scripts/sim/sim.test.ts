import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseArgs } from './args.ts'
import { buildCells, runSim } from './cli.ts'
import { battleSeed, runChunk } from './core.ts'
import { loadPolicy } from './load-policy.ts'
import { renderCsv, renderTable } from './report.ts'

const args = (extra: string[]) => parseArgs(['--enemies', 'slime,diego', '--workers', '0', ...extra], 4)
async function inProcess(extra: string[]) {
  const opts = args(extra)
  const policy = await loadPolicy(opts.policy)
  return runSim(opts, async (job) => runChunk(job.spec, job.baseSeed, job.from, job.to, policy))
}

describe('sim: determinism', () => {
  it('battle seeds are a pure function of base seed and index, and differ across indices', () => {
    expect(battleSeed(1, 0)).toBe(battleSeed(1, 0))
    expect(new Set(Array.from({ length: 500 }, (_, i) => battleSeed(7, i))).size).toBe(500)
    expect(battleSeed(1, 3)).not.toBe(battleSeed(2, 3))
  })

  it('the same flags give an identical report; a different seed does not', async () => {
    const a = await inProcess(['--n', '60', '--seed', '5'])
    const b = await inProcess(['--n', '60', '--seed', '5'])
    const c = await inProcess(['--n', '60', '--seed', '6'])
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    expect(JSON.stringify(a.cells)).not.toBe(JSON.stringify(c.cells))
  })

  it('worker threads reproduce the in-process result exactly', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sim-test-'))
    try {
      const run = (workers: string, out: string) => {
        const r = spawnSync(process.execPath, ['scripts/sim.mjs', '--enemies', 'slime,diego', '--n', '120', '--seed', '9', '--workers', workers, '--json', out], { encoding: 'utf8' })
        expect(r.status, r.stderr).toBe(0)
        return JSON.parse(readFileSync(out, 'utf8'))
      }
      expect(run('3', join(dir, 'a.json'))).toEqual(run('0', join(dir, 'b.json')))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('sim: results', () => {
  it('reports sane metrics and per-skill pick rates that sum to 1', async () => {
    const { cells } = await inProcess(['--n', '80'])
    const cell = cells[0]
    expect(cell.battles).toBe(80)
    expect(cell.winRate + cell.lossRate + cell.escapeRate + cell.timeoutRate).toBeCloseTo(1, 3)
    expect(cell.avgPartyTurns).toBeGreaterThan(0)
    expect(cell.weaknessHitRate).toBeGreaterThanOrEqual(0)
    expect(cell.weaknessHitRate).toBeLessThanOrEqual(1)
    expect(Object.values(cell.skillPickRates).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 1)
    expect(cell.errors).toBe(0)
  })

  it('tougher tuning lowers the win rate, and a stronger policy beats random play', async () => {
    const normal = (await inProcess(['--n', '120', '--enemies', 'satan'])).cells.find((c) => c.encounter === 'satan')!
    const hardMode = (await inProcess(['--n', '120', '--enemies', 'satan', '--difficulty', 'hard', '--enemy-stat-scale', '1.4'])).cells.find((c) => c.encounter === 'satan')!
    expect(hardMode.winRate).toBeLessThan(normal.winRate)
    const smart = (await inProcess(['--n', '120', '--enemies', 'satan'])).cells.find((c) => c.encounter === 'satan')!
    const dumb = (await inProcess(['--n', '120', '--enemies', 'satan', '--policy', 'random'])).cells.find((c) => c.encounter === 'satan')!
    expect(smart.winRate).toBeGreaterThan(dumb.winRate)
  }, 30_000)

  it('flags encounters outside the configured win-rate bounds', async () => {
    const hard = await inProcess(['--n', '40', '--min-win', '0.999'])
    expect(hard.cells.every((c) => c.flag === 'too-hard' || c.winRate >= 0.999)).toBe(true)
    const easy = await inProcess(['--n', '40', '--max-win', '0.001'])
    expect(easy.flagged).toBe(easy.cells.filter((c) => c.winRate > 0.001).length)
    const table = renderTable(easy.cells)
    expect(table).toMatch(/TOO EASY|win/)
  })

  it('a sweep multiplies cells, and CSV has one row per cell', async () => {
    const opts = args(['--n', '20', '--sweep', 'difficulty=easy,normal,hard', '--sweep', 'enemyHpScale=0.8,1.2'])
    expect(buildCells(opts)).toHaveLength(6)
    const report = await inProcess(['--n', '20', '--sweep', 'difficulty=easy,normal,hard', '--sweep', 'enemyHpScale=0.8,1.2'])
    expect(report.cells).toHaveLength(6)
    const csv = renderCsv(report.cells).trim().split('\n')
    expect(csv).toHaveLength(7)
    expect(csv[0]).toMatch(/^encounter,enemies,difficulty,enemyHpScale/)
  })

  it('a battle that throws is counted, not fatal', async () => {
    const throwing = { name: 'boom', choose: () => { throw new Error('policy exploded') } }
    const opts = args(['--n', '5'])
    const report = await runSim(opts, async (job) => runChunk(job.spec, job.baseSeed, job.from, job.to, throwing))
    expect(report.errors).toBe(5)
    expect(report.cells[0].firstError).toBe('policy exploded')
  })
})

describe('sim: arguments', () => {
  it('rejects unknown ids, bad numbers and missing encounters', () => {
    expect(() => parseArgs(['--enemies', 'nope'], 4)).toThrow(/unknown enemy id/)
    expect(() => parseArgs(['--enemies', 'slime', '--party', 'nobody'], 4)).toThrow(/unknown party id/)
    expect(() => parseArgs(['--enemies', 'slime', '--n', 'abc'], 4)).toThrow(/needs a number/)
    expect(() => parseArgs(['--n', '5'], 4)).toThrow(/at least one --enemies/)
    expect(() => parseArgs(['--enemies', 'slime', '--sweep', 'bogus=1'], 4)).toThrow(/--sweep needs/)
    expect(() => parseArgs(['--enemies', 'slime', '--wat'], 4)).toThrow(/unknown option/)
  })

  it('--smoke means 100 battles on 2 workers unless overridden', () => {
    const o = parseArgs(['--enemies', 'slime', '--smoke'], 16)
    expect([o.n, o.workers]).toEqual([100, 2])
    expect(parseArgs(['--enemies', 'slime', '--smoke', '--n', '10'], 16).n).toBe(10)
  })
})
