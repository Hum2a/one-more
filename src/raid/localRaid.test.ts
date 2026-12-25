import { describe, expect, it } from 'vitest'
import { RAID_TURN_MS } from '../worker/raidRoom'
import { createLocalRaid } from './localRaid'

const roster = ['joker', 'skull', 'panther', 'mona']
const config = (count: number, seed: number) => ({ members: roster.slice(0, count).map((partyId, i) => ({ accountId: 'local-' + i, partyId })), bossId: 'gilded-automaton', seed, difficulty: 'easy' as const })
const terminal = (phase: string) => ['won', 'lost', 'escaped'].includes(phase)

/** Deterministic multi-human policy drives only redacted owner projections;
 * it cannot inspect the seed/RNG/battle state or submit for the wrong actor. */
async function simulate(count: number, seed: number, disconnected: boolean) {
  let now = 0
  const host = createLocalRaid(config(count, seed), () => now)
  const controllers = Array.from({ length: count }, (_, i) => host.controller('local-' + i))
  if (disconnected) host.connect('local-' + (count - 1), false)
  const acted = new Set<number>()
  for (let turn = 0; turn < 300; turn++) {
    host.advance()
    const view = controllers[0].getSnapshot().view
    if (terminal(view.phase) || view.abandoned) return { phase: view.phase, abandoned: view.abandoned, acted: [...acted].sort(), version: view.version }
    const index = controllers.findIndex((c) => c.getSnapshot().view.canAct)
    if (index < 0) throw new Error('No human owner after host advancement')
    const controller = controllers[index]
    const { view: owned } = controller.getSnapshot()
    const weakest = owned.enemies.filter((e) => e.hp > 0 && !e.fled).sort((a, b) => a.hp - b.hp)[0]
    const hurt = owned.party.filter((member) => member.hp > 0 && member.hp / member.maxHp < 0.4).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]
    const dead = owned.party.find((member) => member.hp <= 0)
    const from = (id: string, targetUid?: string) => owned.commands.find((row) => row.id === id)?.options.find((choice) => !targetUid || ('targetUid' in choice.action && choice.action.targetUid === targetUid))
    const choice = from('all-out') ?? (dead ? from('item-revival-bead', dead.uid) : undefined)
      ?? (hurt ? from('item-medicine', hurt.uid) : undefined)
      ?? from('gun', weakest?.uid) ?? from('attack', weakest?.uid) ?? from('guard')
    if (!choice) throw new Error('No projected legal command')
    const result = await controller.submit({ expectedVersion: owned.version, actionId: 'seed-' + seed + '-turn-' + turn, action: choice.action })
    expect(result.accepted).toBe(true)
    acted.add(index)
    now += 250
  }
  throw new Error('Unbounded raid simulation')
}

describe('local raid controllers', () => {
  it('drives independent owner views, rejects stale state, marks disconnect and timeout substitutes', async () => {
    let now = 0
    const host = createLocalRaid(config(4, 47), () => now)
    const seats = Array.from({ length: 4 }, (_, i) => host.controller('local-' + i))
    const active = seats.findIndex((c) => c.getSnapshot().view.canAct)
    const other = (active + 1) % seats.length
    expect(active).toBeGreaterThanOrEqual(0)
    const view = seats[active].getSnapshot().view
    const guard = view.commands.find((row) => row.id === 'guard')!.options[0].action
    expect(await seats[other].submit({ actionId: 'wrong', expectedVersion: view.version, action: guard })).toEqual({ accepted: false })
    expect(seats[active].getSnapshot().view.version).toBe(view.version)
    host.connect('local-' + active, false)
    expect(seats.every((c) => c.getSnapshot().view.controllers[active].ai)).toBe(true)
    expect(seats[0].getSnapshot().events.some((event) => event.text.includes('AI substitute turn'))).toBe(true)
    host.connect('local-' + active, true)
    expect(seats[active].getSnapshot().view.controllers[active].ai).toBe(false)
    const version = seats[0].getSnapshot().view.version
    now += RAID_TURN_MS + 1
    host.advance()
    expect(seats[0].getSnapshot().view.version).toBeGreaterThan(version)
    expect(seats[0].getSnapshot().events.some((event) => event.text.includes('AI timed-out turn'))).toBe(true)
    expect(JSON.stringify(seats[0].getSnapshot())).not.toMatch(/rngState|battleId|accountId|seed/)
  })
  it.each([2, 3, 4])('simulates bounded deterministic %i-human parties with independent seats', async (count) => {
    const scenarios = [47, 83].flatMap((seed) => [false, true].map((ai) => ({ seed, ai })))
    for (const { seed, ai } of scenarios) {
      const first = await simulate(count, seed, ai)
      const replay = await simulate(count, seed, ai)
      console.log(`raid-balance count=${count} seed=${seed} ai=${ai} ${first.phase} steps=${first.version} active=${first.acted.join(",")}`)
      expect(first).toEqual(replay)
      expect(first.abandoned).toBe(false)
      expect(first.phase).toBe('won')
      expect(first.acted).toEqual(Array.from({ length: ai ? count - 1 : count }, (_, index) => index))
      if (ai) expect(first.acted).not.toContain(count - 1)
    }
  })
})
