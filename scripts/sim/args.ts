import { PARTY, SHADOWS } from '../../src/game/data.ts'
import { DEFAULT_TUNING, TUNING_KEYS, type Encounter, type Tuning, type TuningKey } from './types.ts'

export interface Options {
  partyIds: string[]
  encounters: Encounter[]
  n: number
  seed: number
  workers: number
  policy: string
  maxSteps: number
  minWin: number
  maxWin: number
  tuning: Tuning
  sweeps: { key: TuningKey; values: (string | number)[] }[]
  json?: string
  csv?: string
  format: 'table' | 'json'
  failOnFlag: boolean
  help: boolean
}

export const HELP = `Headless balance simulation (issue #33)

  npm run sim -- --party joker,skull,panther,mona --enemies cendrillon,slime --n 5000 --difficulty hard

Battle setup
  --party a,b,c,d        party ids (default joker,skull,panther,mona)
  --enemies a,b,c        one encounter; repeat the flag for several encounters
  --n N                  battles per encounter and sweep cell (default 1000)
  --seed N               base seed; same seed + same flags = same output (default 1)
  --difficulty d         story | easy | normal | hard | merciless (default normal)
  --policy p             greedy (default), random, or a path to a policy module
  --max-steps N          action cap per battle before it counts as a timeout (default 800)

Tuning overrides (applied on top of difficulty; 1 = unchanged)
  --enemy-hp-scale x     --enemy-stat-scale x     (enemy St/Ma, i.e. damage dealt)
  --party-hp-scale x     --party-stat-scale x

Sweeps (cartesian product, repeatable)
  --sweep difficulty=easy,normal,hard
  --sweep enemyHpScale=0.8,1,1.2
  keys: ${TUNING_KEYS.join(', ')}

Output
  --format table|json    stdout format (default table)
  --json file            also write the full report as JSON
  --csv file             also write one CSV row per encounter x sweep cell
  --min-win x --max-win x   flag encounters outside these win rates (default 0.2 / 0.95)
  --fail-on-flag         exit 3 if any encounter is flagged

Execution
  --workers N            worker threads (default: CPU count - 1, max 8). 0 runs in-process.
  --smoke                shorthand for --n 100 --workers 2: exits 1 if any battle throws
`

class UsageError extends Error {}
export { UsageError }

function num(flag: string, value: string | undefined): number {
  const parsed = Number(value)
  if (value === undefined || value === '' || !Number.isFinite(parsed)) throw new UsageError(`${flag} needs a number, got "${value ?? ''}"`)
  return parsed
}

function list(value: string | undefined, flag: string): string[] {
  const items = (value ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  if (items.length === 0) throw new UsageError(`${flag} needs a comma-separated list`)
  return items
}

const SCALE_FLAGS: Record<string, TuningKey> = {
  '--enemy-hp-scale': 'enemyHpScale', '--enemy-stat-scale': 'enemyStatScale',
  '--party-hp-scale': 'partyHpScale', '--party-stat-scale': 'partyStatScale',
}

export function parseArgs(argv: string[], cpus: number): Options {
  const opts: Options = {
    partyIds: ['joker', 'skull', 'panther', 'mona'], encounters: [], n: 1000, seed: 1, workers: Math.max(1, Math.min(8, cpus - 1)),
    policy: 'greedy', maxSteps: 800, minWin: 0.2, maxWin: 0.95, tuning: { ...DEFAULT_TUNING }, sweeps: [], format: 'table',
    failOnFlag: false, help: false,
  }
  let smoke = false
  let nSet = false
  let workersSet = false
  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i]
    if (raw === '--') continue
    const eq = raw.indexOf('=')
    const flag = raw.startsWith('--') && eq > 0 ? raw.slice(0, eq) : raw
    const take = () => (raw.startsWith('--') && eq > 0 ? raw.slice(eq + 1) : argv[++i])
    switch (flag) {
      case '--help': case '-h': opts.help = true; break
      case '--party': opts.partyIds = list(take(), flag); break
      case '--enemies': { const ids = list(take(), flag); opts.encounters.push({ name: ids.join('+'), enemyIds: ids }); break }
      case '--n': opts.n = Math.floor(num(flag, take())); nSet = true; break
      case '--seed': opts.seed = Math.floor(num(flag, take())) >>> 0; break
      case '--difficulty': { const d = take(); if (d !== 'story' && d !== 'easy' && d !== 'normal' && d !== 'hard' && d !== 'merciless') throw new UsageError(`--difficulty must be story, easy, normal, hard or merciless, got "${d}"`); opts.tuning.difficulty = d; break }
      case '--policy': opts.policy = list(take(), flag)[0]; break
      case '--max-steps': opts.maxSteps = Math.floor(num(flag, take())); break
      case '--min-win': opts.minWin = num(flag, take()); break
      case '--max-win': opts.maxWin = num(flag, take()); break
      case '--workers': opts.workers = Math.floor(num(flag, take())); workersSet = true; break
      case '--json': opts.json = take(); break
      case '--csv': opts.csv = take(); break
      case '--format': { const f = take(); if (f !== 'table' && f !== 'json') throw new UsageError(`--format must be table or json, got "${f}"`); opts.format = f; break }
      case '--fail-on-flag': opts.failOnFlag = true; break
      case '--smoke': smoke = true; break
      case '--sweep': {
        const spec = take() ?? ''
        const at = spec.indexOf('=')
        const key = spec.slice(0, at) as TuningKey
        if (at < 1 || !TUNING_KEYS.includes(key)) throw new UsageError(`--sweep needs key=v1,v2 with key one of ${TUNING_KEYS.join(', ')}`)
        const values = list(spec.slice(at + 1), '--sweep')
        opts.sweeps.push({ key, values: key === 'difficulty' ? values : values.map((v) => num(`--sweep ${key}`, v)) })
        break
      }
      default:
        if (SCALE_FLAGS[flag]) (opts.tuning as unknown as Record<string, number>)[SCALE_FLAGS[flag]] = num(flag, take())
        else throw new UsageError(`unknown option ${raw}`)
    }
  }
  if (smoke) { if (!nSet) opts.n = 100; if (!workersSet) opts.workers = 2 }
  if (opts.encounters.length === 0 && !opts.help) throw new UsageError('give at least one --enemies list (see --help)')
  if (opts.n < 1) throw new UsageError('--n must be at least 1')
  const partyKnown = new Set(PARTY.map((p) => p.id))
  const shadowKnown = new Set(SHADOWS.map((s) => s.id))
  for (const id of opts.partyIds) if (!partyKnown.has(id)) throw new UsageError(`unknown party id "${id}". Known: ${[...partyKnown].join(', ')}`)
  for (const enc of opts.encounters) for (const id of enc.enemyIds) if (!shadowKnown.has(id)) throw new UsageError(`unknown enemy id "${id}". Known: ${[...shadowKnown].join(', ')}`)
  for (const sweep of opts.sweeps) {
    if (sweep.key === 'difficulty') for (const v of sweep.values) if (!['story', 'easy', 'normal', 'hard', 'merciless'].includes(String(v))) throw new UsageError(`sweep difficulty values must be story/easy/normal/hard/merciless, got "${v}"`)
  }
  return opts
}
