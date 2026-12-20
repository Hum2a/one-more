import { parentPort } from 'node:worker_threads'
import { runChunk } from './core.ts'
import { loadPolicy } from './load-policy.ts'
import type { Aggregate, BattleSpec } from './types.ts'

export interface ChunkJob {
  id: number
  spec: Omit<BattleSpec, 'seed'>
  baseSeed: number
  from: number
  to: number
  policy: string
}
export interface ChunkDone { id: number; agg?: Aggregate; error?: string }

if (!parentPort) throw new Error('sim worker must run inside a worker thread')
const port = parentPort
port.on('message', async (job: ChunkJob) => {
  try {
    const policy = await loadPolicy(job.policy)
    port.postMessage({ id: job.id, agg: runChunk(job.spec, job.baseSeed, job.from, job.to, policy) } satisfies ChunkDone)
  } catch (error) {
    port.postMessage({ id: job.id, error: error instanceof Error ? error.message : String(error) } satisfies ChunkDone)
  }
})
