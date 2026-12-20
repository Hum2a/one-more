import { writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { performance } from 'node:perf_hooks'
import { Worker } from 'node:worker_threads'
import { HELP, parseArgs, UsageError, type Options } from './args.ts'
import { emptyAggregate, mergeAggregate, runChunk } from './core.ts'
import { loadPolicy } from './load-policy.ts'
import { renderCsv, renderTable, summarize, type CellReport } from './report.ts'
import type { Aggregate, BattleSpec, Encounter, Tuning } from './types.ts'
import type { ChunkDone, ChunkJob } from './worker.ts'

const CHUNK = 100

interface Cell { encounter: Encounter; tuning: Tuning }

/** Cartesian product of sweeps (each encounter x each parameter combination), in a stable order. */
export function buildCells(opts: Pick<Options, 'encounters' | 'tuning' | 'sweeps'>): Cell[] {
  let tunings: Tuning[] = [{ ...opts.tuning }]
  for (const sweep of opts.sweeps) {
    tunings = tunings.flatMap((base) => sweep.values.map((value) => ({ ...base, [sweep.key]: value }) as Tuning))
  }
  return opts.encounters.flatMap((encounter) => tunings.map((tuning) => ({ encounter, tuning })))
}

export interface SimReport {
  options: { partyIds: string[]; n: number; seed: number; policy: string; maxSteps: number; minWin: number; maxWin: number; sweeps: Options['sweeps'] }
  cells: CellReport[]
  flagged: number
  errors: number
}

type ChunkRunner = (job: Omit<ChunkJob, 'id'>) => Promise<Aggregate>

/** Run every cell. The result depends only on the options, never on worker count or finish order. */
export async function runSim(opts: Options, runChunkJob: ChunkRunner, onProgress?: (done: number, total: number) => void): Promise<SimReport> {
  const cells = buildCells(opts)
  const aggs = cells.map(() => emptyAggregate())
  const jobs: { cell: number; job: Omit<ChunkJob, 'id'> }[] = []
  cells.forEach((cell, index) => {
    const spec: Omit<BattleSpec, 'seed'> = { partyIds: opts.partyIds, enemyIds: cell.encounter.enemyIds, tuning: cell.tuning, maxSteps: opts.maxSteps }
    for (let from = 0; from < opts.n; from += CHUNK) {
      jobs.push({ cell: index, job: { spec, baseSeed: opts.seed, from, to: Math.min(opts.n, from + CHUNK), policy: opts.policy } })
    }
  })
  let done = 0
  let next = 0
  const lanes = Math.max(1, opts.workers)
  await Promise.all(Array.from({ length: lanes }, async () => {
    while (next < jobs.length) {
      const item = jobs[next++]
      mergeAggregate(aggs[item.cell], await runChunkJob(item.job))
      onProgress?.(++done, jobs.length)
    }
  }))
  const reports = cells.map((cell, i) => summarize(cell.encounter, cell.tuning, aggs[i], { minWin: opts.minWin, maxWin: opts.maxWin }))
  return {
    options: { partyIds: opts.partyIds, n: opts.n, seed: opts.seed, policy: opts.policy, maxSteps: opts.maxSteps, minWin: opts.minWin, maxWin: opts.maxWin, sweeps: opts.sweeps },
    cells: reports,
    flagged: reports.filter((r) => r.flag !== 'ok').length,
    errors: reports.reduce((sum, r) => sum + r.errors, 0),
  }
}

function threadRunner(workers: number): { run: ChunkRunner; close: () => Promise<void> } {
  const pool = Array.from({ length: workers }, () => new Worker(new URL('./worker.mjs', import.meta.url)))
  const idle = [...pool]
  const waiting: ((w: Worker) => void)[] = []
  let nextId = 0
  const acquire = () => new Promise<Worker>((resolve) => { const w = idle.pop(); if (w) resolve(w); else waiting.push(resolve) })
  const release = (w: Worker) => { const waiter = waiting.shift(); if (waiter) waiter(w); else idle.push(w) }
  return {
    run: async (job) => {
      const worker = await acquire()
      try {
        return await new Promise<Aggregate>((resolve, reject) => {
          const id = nextId++
          const onMessage = (msg: ChunkDone) => {
            if (msg.id !== id) return
            worker.off('message', onMessage)
            worker.off('error', onError)
            if (msg.agg) resolve(msg.agg)
            else reject(new Error(msg.error ?? 'worker failed'))
          }
          const onError = (error: Error) => { worker.off('message', onMessage); reject(error) }
          worker.on('message', onMessage)
          worker.once('error', onError)
          worker.postMessage({ ...job, id } satisfies ChunkJob)
        })
      } finally {
        release(worker)
      }
    },
    close: async () => { await Promise.all(pool.map((w) => w.terminate())) },
  }
}

export async function main(argv: string[]): Promise<number> {
  let opts: Options
  try {
    opts = parseArgs(argv, cpus().length)
  } catch (error) {
    if (error instanceof UsageError) { console.error(`sim: ${error.message}\nRun with --help for usage.`); return 64 }
    throw error
  }
  if (opts.help) { console.log(HELP); return 0 }
  const started = performance.now()
  const total = buildCells(opts).length * opts.n
  const quiet = opts.format === 'json' || !process.stderr.isTTY
  let report: SimReport
  if (opts.workers > 0) {
    const pool = threadRunner(opts.workers)
    try {
      report = await runSim(opts, pool.run, quiet ? undefined : (d, t) => process.stderr.write(`\r${d}/${t} chunks`))
    } finally {
      await pool.close()
    }
  } else {
    const policy = await loadPolicy(opts.policy)
    report = await runSim(opts, async (job) => runChunk(job.spec, job.baseSeed, job.from, job.to, policy))
  }
  const seconds = (performance.now() - started) / 1000
  if (!quiet) process.stderr.write('\r')
  if (opts.json) writeFileSync(opts.json, `${JSON.stringify(report, null, 2)}\n`)
  if (opts.csv) writeFileSync(opts.csv, renderCsv(report.cells))
  if (opts.format === 'json') console.log(JSON.stringify(report, null, 2))
  else {
    console.log(renderTable(report.cells))
    console.log(`\n${total} battles in ${seconds.toFixed(1)}s (${Math.round(total / Math.max(seconds, 0.001))}/s, ${opts.workers} worker${opts.workers === 1 ? '' : 's'}, seed ${opts.seed}, policy ${opts.policy})`)
    if (report.flagged > 0) console.log(`${report.flagged} cell(s) outside win-rate bounds ${opts.minWin}..${opts.maxWin}`)
  }
  if (report.errors > 0) { console.error(`sim: ${report.errors} battle(s) threw`); return 1 }
  if (opts.failOnFlag && report.flagged > 0) return 3
  return 0
}
