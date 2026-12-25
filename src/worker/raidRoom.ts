/** Co-op raid authority prototype (#112). Runs the real deterministic battle
 * engine; transport must authenticate the account and atomically persist each
 * accepted transition. No live routes, rewards, or network deployment. */
import { applyAction, createBattle, hashState, activeCombatant, choosePartyAction, performEnemyTurn, type Action, type BattleState, type BattleEvent, type Difficulty } from '../engine'
import { validateAction } from '../protocol'
import { PARTY_BY_ID, UNIT_BY_ID } from '../game/data'
import type { RaidView } from '../raid/contracts'
import { raidActionAvailable, raidCommands } from './raidCommands'
export const RAID_TURN_MS = 45_000
const MAX_AUTOMATIC_STEPS = 64
const MAX_TOTAL_STEPS = 1000
export interface RaidMember { accountId: string; partyId: string }
interface RaidSlot extends RaidMember { uid: string; connected: boolean }
export interface RaidPersisted {
  state: BattleState
  slots: RaidSlot[]
  version: number
  deadlineMs: number
  actionIds: string[]
  abandoned: boolean
}
export interface RaidConfig { members: RaidMember[]; bossId: string; seed: number; difficulty?: Difficulty }
const terminal = (state: BattleState) => state.phase === 'won' || state.phase === 'lost' || state.phase === 'escaped'
export class RaidRoom {
  private readonly data: RaidPersisted
  constructor(data: RaidPersisted) { this.data = structuredClone(data) }
  static create(config: RaidConfig, nowMs: number): RaidRoom {
    const members = config.members
    if (members.length < 2 || members.length > 4 || new Set(members.map((m) => m.accountId)).size !== members.length ||
      new Set(members.map((m) => m.partyId)).size !== members.length || members.some((m) => !Object.hasOwn(PARTY_BY_ID, m.partyId)) ||
      !Object.hasOwn(UNIT_BY_ID, config.bossId) || !UNIT_BY_ID[config.bossId]?.boss ||
      !Number.isInteger(config.seed) || config.seed < 0 || config.seed > 0xffffffff) throw new Error('Invalid raid configuration')
    const state = createBattle({ partyIds: members.map((m) => m.partyId), enemyIds: [config.bossId], seed: config.seed, difficulty: config.difficulty })
    // Explicit party-size HP scaling; all existing boss phase logic remains in the engine.
    const scale = 0.7 + (members.length - 2) * 0.15
    const boss = state.enemies[0]!
    boss.maxHp = Math.ceil(boss.maxHp * scale)
    boss.hp = boss.maxHp
    const slots = members.map((m, i) => ({ ...m, uid: state.party[i]!.uid, connected: true }))
    return new RaidRoom({ state, slots, version: 0, deadlineMs: nowMs + RAID_TURN_MS, actionIds: [], abandoned: false })
  }
  serialize(): RaidPersisted { return structuredClone(this.data) }
  private canPlay() { return !terminal(this.data.state) && !this.data.abandoned }
  private activeSlot(): RaidSlot | undefined { return this.data.slots.find((slot) => slot.uid === this.data.state.activeUid) }
  private setResult(next: BattleState, nowMs: number): boolean {
    if (hashState(next) === hashState(this.data.state)) return false
    const previous = this.data.state
    this.data.state = next
    this.data.version++
    if (next.activeUid !== previous.activeUid || next.phase !== previous.phase || next.round !== previous.round || next.pendingOneMore !== previous.pendingOneMore) {
      this.data.deadlineMs = nowMs + RAID_TURN_MS
    }
    if (!terminal(next) && this.data.version >= MAX_TOTAL_STEPS) this.data.abandoned = true
    return true
  }
  /** Read only for a member; no RNG or encounter seed in the projection. */
  view(accountId: string): RaidView {
    if (!this.data.slots.some((slot) => slot.accountId === accountId)) throw new Error('Raid unavailable')
    const { state, slots } = this.data
    const unit = (u: BattleState['party'][number]) => ({ uid: u.uid, name: u.name, hp: u.hp, maxHp: u.maxHp, sp: u.sp, maxSp: u.maxSp, down: u.down, guarding: u.guarding, fled: Boolean(u.fled), boss: Boolean(u.boss) })
    const canAct = this.canPlay() && this.activeSlot()?.accountId === accountId && this.activeSlot()?.connected === true && state.phase !== 'enemy'
    return { version: this.data.version, round: state.round, phase: state.phase, activeUid: state.activeUid,
      deadlineMs: this.canPlay() ? this.data.deadlineMs : undefined, abandoned: this.data.abandoned,
      party: state.party.map((u) => ({ ...unit(u), skills: [...u.skills], ammo: u.ammo })),
      enemies: state.enemies.map((u) => ({ ...unit(u), discovered: { ...u.discovered } })),
      controllers: slots.map((s) => ({ uid: s.uid, you: s.accountId === accountId, ai: !s.connected })),
      canAct,
      commands: canAct ? raidCommands(state) : [],
      pendingOneMore: state.pendingOneMore,
    }
  }
  setConnected(accountId: string, connected: boolean): void {
    const slot = this.data.slots.find((s) => s.accountId === accountId)
    if (!slot) throw new Error('Raid unavailable')
    slot.connected = connected
  }
  /** Run enemy turns and disconnected players on trusted server clocks only.
   * Work bounded per invocation; a future alarm can continue. */
  advance(nowMs: number): BattleEvent[] {
    const events: BattleEvent[] = []
    for (let i = 0; i < MAX_AUTOMATIC_STEPS && this.canPlay(); i++) {
      const state = this.data.state
      const actor = activeCombatant(state)
      let result: ReturnType<typeof applyAction>
      let substitute: BattleEvent | undefined
      if (state.phase === 'enemy') result = performEnemyTurn(state)
      else {
        const slot = this.activeSlot()
        if (actor.side !== 'party' || !slot) break
        if (slot.connected && nowMs < this.data.deadlineMs) break
        substitute = { kind: 'info', text: slot.connected ? 'AI timed-out turn for ' + actor.name + '.' : 'AI substitute turn for ' + actor.name + '.', actorUid: actor.uid }
        const action = choosePartyAction(state) ?? { type: 'guard' }
        result = applyAction(state, action)
        if (hashState(result.state) === hashState(state)) result = applyAction(state, { type: 'guard' })
      }
      if (!this.setResult(result.state, nowMs)) break
      if (substitute) events.push(substitute)
      events.push(...result.events)
    }
    return events
  }
  act(accountId: string, expectedVersion: number, actionId: string, rawAction: unknown, nowMs: number): { accepted: boolean; events: BattleEvent[] } {
    if (!this.data.slots.some((s) => s.accountId === accountId) || !/^[a-zA-Z0-9_-]{1,128}$/.test(actionId)) return { accepted: false, events: [] }
    const key = accountId + ':' + actionId
    if (this.data.actionIds.includes(key)) return { accepted: true, events: [] }
    if (!this.canPlay() || this.data.version !== expectedVersion || nowMs >= this.data.deadlineMs ||
      !this.activeSlot()?.connected || this.activeSlot()?.accountId !== accountId || this.data.state.phase === 'enemy') return { accepted: false, events: [] }
    const parsed = validateAction(rawAction)
    if (!parsed.ok || !raidActionAvailable(this.data.state, parsed.value)) return { accepted: false, events: [] }
    const result = applyAction(this.data.state, parsed.value as Action)
    if (!this.setResult(result.state, nowMs)) return { accepted: false, events: [] }
    this.data.actionIds.push(key)
    // Finite run has a bound on action IDs, so never evict live IDs.
    return { accepted: true, events: [...result.events, ...this.advance(nowMs)] }
  }
}
