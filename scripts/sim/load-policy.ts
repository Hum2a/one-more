import { isAbsolute, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { POLICIES } from './policy.ts'
import type { PartyPolicy } from './types.ts'

const cache = new Map<string, PartyPolicy>()

/** A built-in name (`greedy`, `random`) or a path to a module whose default (or `policy`) export is a PartyPolicy. */
export async function loadPolicy(nameOrPath: string): Promise<PartyPolicy> {
  const builtin = POLICIES[nameOrPath]
  if (builtin) return builtin
  const hit = cache.get(nameOrPath)
  if (hit) return hit
  const file = isAbsolute(nameOrPath) ? nameOrPath : resolve(process.cwd(), nameOrPath)
  const mod = (await import(pathToFileURL(file).href)) as { default?: PartyPolicy; policy?: PartyPolicy }
  const policy = mod.default ?? mod.policy
  if (!policy || typeof policy.choose !== 'function') {
    throw new Error(`policy module ${nameOrPath} must export a PartyPolicy ({ name, choose }) as default or "policy"`)
  }
  cache.set(nameOrPath, policy)
  return policy
}
