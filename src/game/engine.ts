import {
  AILMENT_ELEMENT, ITEMS, PARTY_BY_ID, SHADOW_BY_ID, SKILLS, TECHNICAL_AGAINST,
  type Affinity, type Ailment, type BuffStat, type Element, type Skill, type Stats, type UnitDef,
} from './data'

export type Side = 'party' | 'enemy'
export type Difficulty = 'easy' | 'normal' | 'hard'
export type Phase = 'player' | 'enemy' | 'holdup' | 'won' | 'lost'

export interface Combatant {
  uid: string
  defId: string
  name: string
  persona?: string
  role: string
  side: Side
  maxHp: number
  hp: number
  maxSp: number
  sp: number
  stats: Stats
  affinities: Partial<Record<Element, Affinity>>
  skills: string[]
  accent: string
  glyph: string
  down: boolean
  guarding: boolean
  buffs: Record<BuffStat, { stage: number; turns: number }>
  status?: { kind: Ailment; turns: number }
  boss?: boolean
}

export interface BattleEvent {
  kind: 'damage' | 'heal' | 'miss' | 'weak' | 'crit' | 'resist' | 'null' | 'drain' | 'repel' | 'down' | 'one-more' | 'baton' | 'holdup' | 'all-out' | 'buff' | 'status' | 'guard' | 'item' | 'info' | 'win' | 'lose' | 'technical'
  text: string
  targetUid?: string
  amount?: number
}

export interface BattleState {
  party: Combatant[]
  enemies: Combatant[]
  round: number
  queue: string[]
  queueIndex: number
  activeUid: string
  phase: Phase
  pendingOneMore: boolean
  batonRank: number
  actedUids: string[]
  items: Record<string, number>
  difficulty: Difficulty
  rngState: number
  log: string[]
  stats: { damageDealt: number; allOuts: number; turnsTaken: number; oneMores: number }
  bossWeakness?: Element
}

export type Action =
  | { type: 'attack'; targetUid: string }
  | { type: 'gun'; targetUid: string }
  | { type: 'skill'; skillId: string; targetUid?: string }
  | { type: 'item'; itemId: string; targetUid: string }
  | { type: 'guard' }
  | { type: 'baton'; targetUid: string }
  | { type: 'all-out' }
  | { type: 'spare' }

const DIFF_SCALE: Record<Difficulty, number> = { easy: 0.85, normal: 1, hard: 1.18 }
const BOSS_WEAKNESSES: Element[] = ['fire', 'ice', 'elec', 'wind', 'psy', 'nuke']

function makeCombatant(def: UnitDef, side: Side, index: number, difficulty: Difficulty): Combatant {
  const scale = side === 'enemy' ? DIFF_SCALE[difficulty] : 1
  const maxHp = Math.round(def.hp * scale)
  return {
    uid: `${side}-${def.id}-${index}`,
    defId: def.id, name: def.name, persona: def.persona, role: def.role, side,
    maxHp, hp: maxHp, maxSp: def.sp, sp: def.sp,
    stats: { ...def.stats, st: Math.round(def.stats.st * scale), ma: Math.round(def.stats.ma * scale) },
    affinities: { ...def.affinities }, skills: [...def.skills], accent: def.accent, glyph: def.glyph,
    down: false, guarding: false,
    buffs: { atk: { stage: 0, turns: 0 }, def: { stage: 0, turns: 0 }, agi: { stage: 0, turns: 0 } },
    boss: def.id === 'reaper',
  }
}

export interface CreateOptions {
  partyIds: string[]
  enemyIds: string[]
  difficulty?: Difficulty
  seed?: number
  carry?: Record<string, { hp: number; sp: number }>
}

export function createBattle(opts: CreateOptions): BattleState {
  const difficulty = opts.difficulty ?? 'normal'
  const party = opts.partyIds.map((id, i) => makeCombatant(PARTY_BY_ID[id], 'party', i, difficulty))
  const enemies = opts.enemyIds.map((id, i) => makeCombatant(SHADOW_BY_ID[id], 'enemy', i, difficulty))
  if (opts.carry) {
    for (const member of party) {
      const saved = opts.carry[member.defId]
      if (saved) { member.hp = Math.max(1, Math.min(member.maxHp, saved.hp)); member.sp = Math.max(0, Math.min(member.maxSp, saved.sp)) }
    }
  }
  const state: BattleState = {
    party, enemies, round: 1, queue: [], queueIndex: 0, activeUid: '', phase: 'player',
    pendingOneMore: false, batonRank: 0, actedUids: [],
    items: Object.fromEntries(ITEMS.map((i) => [i.id, i.stock])),
    difficulty, rngState: (opts.seed ?? 123456789) >>> 0, log: ['The shadows stir…'],
    stats: { damageDealt: 0, allOuts: 0, turnsTaken: 0, oneMores: 0 },
    bossWeakness: enemies.some((e) => e.boss) ? 'fire' : undefined,
  }
  startRound(state, [])
  return state
}

export function allCombatants(state: BattleState): Combatant[] { return [...state.party, ...state.enemies] }
export function findCombatant(state: BattleState, uid: string): Combatant | undefined { return allCombatants(state).find((c) => c.uid === uid) }
export function activeCombatant(state: BattleState): Combatant { return findCombatant(state, state.activeUid) ?? state.party[0] }
export function living(list: Combatant[]): Combatant[] { return list.filter((c) => c.hp > 0) }

function rng(state: BattleState): number {
  // mulberry32 — small, deterministic, good enough for a simulator.
  state.rngState = (state.rngState + 0x6d2b79f5) >>> 0
  let t = state.rngState
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

function effectiveAgility(c: Combatant): number {
  return c.stats.ag * (1 + 0.25 * c.buffs.agi.stage)
}

function startRound(state: BattleState, events: BattleEvent[]) {
  state.queue = living(allCombatants(state))
    .sort((a, b) => effectiveAgility(b) - effectiveAgility(a) || a.uid.localeCompare(b.uid))
    .map((c) => c.uid)
  state.queueIndex = 0
  state.actedUids = []
  beginTurn(state, events)
}

function pushLog(state: BattleState, events: BattleEvent[], event: BattleEvent) {
  events.push(event)
  state.log = [...state.log.slice(-39), event.text]
}

function checkEnd(state: BattleState, events: BattleEvent[]): boolean {
  if (living(state.enemies).length === 0) {
    state.phase = 'won'
    pushLog(state, events, { kind: 'win', text: 'The shadows dissolve. Victory!' })
    return true
  }
  if (living(state.party).length === 0) {
    state.phase = 'lost'
    pushLog(state, events, { kind: 'lose', text: 'The party has fallen…' })
    return true
  }
  return false
}

function beginTurn(state: BattleState, events: BattleEvent[]) {
  if (checkEnd(state, events)) return
  while (state.queueIndex < state.queue.length) {
    const unit = findCombatant(state, state.queue[state.queueIndex])
    if (unit && unit.hp > 0) break
    state.queueIndex++
  }
  if (state.queueIndex >= state.queue.length) {
    state.round++
    // Buffs tick down at round end.
    for (const c of allCombatants(state)) {
      for (const key of ['atk', 'def', 'agi'] as BuffStat[]) {
        if (c.buffs[key].turns > 0) {
          c.buffs[key].turns--
          if (c.buffs[key].turns === 0) c.buffs[key].stage = 0
        }
      }
    }
    if (state.bossWeakness) {
      const idx = BOSS_WEAKNESSES.indexOf(state.bossWeakness)
      state.bossWeakness = BOSS_WEAKNESSES[(idx + 1) % BOSS_WEAKNESSES.length]
      pushLog(state, events, { kind: 'info', text: 'The Reaper’s aura shifts…' })
    }
    startRound(state, events)
    return
  }
  const unit = findCombatant(state, state.queue[state.queueIndex])!
  state.activeUid = unit.uid
  state.pendingOneMore = false
  state.batonRank = 0
  unit.guarding = false
  if (unit.down) {
    unit.down = false
    pushLog(state, events, { kind: 'info', text: `${unit.name} gets back up.`, targetUid: unit.uid })
  }
  // Status ticks at the start of the afflicted unit's turn.
  if (unit.status) {
    const { kind } = unit.status
    if (kind === 'burn') {
      const dmg = Math.max(4, Math.round(unit.maxHp * 0.06))
      unit.hp = Math.max(1, unit.hp - dmg)
      pushLog(state, events, { kind: 'status', text: `${unit.name} is burned for ${dmg}.`, targetUid: unit.uid, amount: dmg })
    }
    unit.status.turns--
    if (unit.status.turns <= 0) {
      pushLog(state, events, { kind: 'info', text: `${unit.name} shakes off the ${kind}.`, targetUid: unit.uid })
      unit.status = undefined
    } else if (kind === 'shock' || kind === 'freeze') {
      if (rng(state) < 0.45) {
        pushLog(state, events, { kind: 'status', text: `${unit.name} is ${kind === 'shock' ? 'shocked' : 'frozen'} and can't move!`, targetUid: unit.uid })
        state.queueIndex++
        beginTurn(state, events)
        return
      }
    }
  }
  state.phase = unit.side === 'party' ? 'player' : 'enemy'
}

function advanceTurn(state: BattleState, events: BattleEvent[]) {
  if (checkEnd(state, events)) return
  const active = activeCombatant(state)
  if (!state.actedUids.includes(active.uid)) state.actedUids.push(active.uid)
  state.pendingOneMore = false
  state.batonRank = 0
  state.queueIndex++
  beginTurn(state, events)
}

function affinityOf(state: BattleState, target: Combatant, element: Element): Affinity | undefined {
  if (target.boss && state.bossWeakness === element) return 'weak'
  return target.affinities[element]
}

interface HitResult { downed: boolean; crit: boolean; weak: boolean; technical: boolean }

function dealDamage(state: BattleState, events: BattleEvent[], attacker: Combatant, target: Combatant, skill: Skill, powerOverride?: number): HitResult {
  const element = skill.element ?? 'phys'
  const result: HitResult = { downed: false, crit: false, weak: false, technical: false }
  // Accuracy
  const acc = skill.accuracy + (attacker.buffs.agi.stage - target.buffs.agi.stage) * 8
    + (attacker.status?.kind === 'dizzy' ? -20 : 0) + (attacker.stats.ag - target.stats.ag) * 0.4
  if (rng(state) * 100 > Math.max(35, Math.min(99, acc))) {
    pushLog(state, events, { kind: 'miss', text: `${attacker.name}'s ${skill.name} misses ${target.name}.`, targetUid: target.uid })
    return result
  }
  const affinity = affinityOf(state, target, element)
  if (affinity === 'null') {
    pushLog(state, events, { kind: 'null', text: `${target.name} nullifies ${skill.name}.`, targetUid: target.uid })
    return result
  }
  const isPhysical = element === 'phys' || element === 'gun'
  const atkStat = isPhysical ? attacker.stats.st : attacker.stats.ma
  const power = powerOverride ?? skill.power
  let damage = power * (0.75 + atkStat / 60) * (50 / (50 + target.stats.en))
  damage *= 1 + 0.4 * attacker.buffs.atk.stage
  damage *= 1 - 0.3 * target.buffs.def.stage
  if (attacker.side === 'party') damage *= 1 + 0.25 * state.batonRank
  damage *= 0.9 + rng(state) * 0.2

  const technical = !!target.status && TECHNICAL_AGAINST[target.status.kind].includes(element)
  if (technical) { damage *= 1.8; result.technical = true }
  if (affinity === 'weak') { damage *= 1.5; result.weak = true }
  if (affinity === 'resist') damage *= 0.5

  const critChance = isPhysical ? 0.05 + attacker.stats.lu / 400 + (skill.critBonus ?? 0) : 0.02 + attacker.stats.lu / 600
  result.crit = rng(state) < critChance
  if (result.crit) damage *= 1.5
  if (target.guarding) damage *= 0.5
  const amount = Math.max(1, Math.round(damage))

  if (affinity === 'drain') {
    const healed = Math.min(target.maxHp - target.hp, amount)
    target.hp += healed
    pushLog(state, events, { kind: 'drain', text: `${target.name} drains ${skill.name} and recovers ${healed} HP.`, targetUid: target.uid, amount: healed })
    return result
  }
  if (affinity === 'repel') {
    attacker.hp = Math.max(0, attacker.hp - amount)
    pushLog(state, events, { kind: 'repel', text: `${target.name} repels ${skill.name} back at ${attacker.name} for ${amount}!`, targetUid: attacker.uid, amount })
    return result
  }

  const wasDown = target.down
  target.hp = Math.max(0, target.hp - amount)
  if (attacker.side === 'party') state.stats.damageDealt += amount
  const tags = [result.weak ? 'WEAK' : '', result.crit ? 'CRITICAL' : '', result.technical ? 'TECHNICAL' : '', affinity === 'resist' ? 'RESIST' : ''].filter(Boolean).join(' · ')
  pushLog(state, events, {
    kind: result.weak ? 'weak' : result.crit ? 'crit' : result.technical ? 'technical' : affinity === 'resist' ? 'resist' : 'damage',
    text: `${attacker.name} hits ${target.name} with ${skill.name} for ${amount}${tags ? ` (${tags})` : ''}.`,
    targetUid: target.uid, amount,
  })

  // Ailment rider (elemental skills can inflict their matching ailment)
  const ailment = skill.ailment ?? (['fire', 'elec', 'ice'].includes(element) ? (Object.keys(AILMENT_ELEMENT) as Ailment[]).find((a) => AILMENT_ELEMENT[a] === element) : undefined)
  const ailmentChance = skill.ailmentChance ?? 0.12
  if (ailment && target.hp > 0 && !target.status && rng(state) < ailmentChance) {
    target.status = { kind: ailment, turns: 3 }
    pushLog(state, events, { kind: 'status', text: `${target.name} is afflicted with ${ailment}!`, targetUid: target.uid })
  }

  if (target.hp > 0 && !wasDown && !target.guarding && (result.weak || result.crit || result.technical)) {
    target.down = true
    result.downed = true
    pushLog(state, events, { kind: 'down', text: `${target.name} is knocked down!`, targetUid: target.uid })
  }
  return result
}

function targetsFor(state: BattleState, actor: Combatant, skill: Skill, targetUid?: string): Combatant[] {
  const foes = actor.side === 'party' ? state.enemies : state.party
  const allies = actor.side === 'party' ? state.party : state.enemies
  switch (skill.target) {
    case 'allEnemies': return living(foes)
    case 'allAllies': return living(allies)
    case 'self': return [actor]
    case 'ally': {
      const t = targetUid ? findCombatant(state, targetUid) : undefined
      return t ? [t] : [actor]
    }
    default: {
      const t = targetUid ? findCombatant(state, targetUid) : living(foes)[0]
      return t && t.hp > 0 ? [t] : []
    }
  }
}

function executeSkill(state: BattleState, events: BattleEvent[], actor: Combatant, skill: Skill, targetUid?: string): boolean {
  // Returns true if a One More was earned.
  const targets = targetsFor(state, actor, skill, targetUid)
  if (skill.kind === 'damage') {
    let earned = false
    for (const target of targets) {
      const hit = dealDamage(state, events, actor, target, skill)
      if (hit.downed) earned = true
    }
    return earned
  }
  for (const target of targets) {
    if (skill.kind === 'heal') {
      const amount = Math.min(target.maxHp - target.hp, Math.round(skill.power * (0.8 + actor.stats.ma / 80)))
      target.hp += amount
      pushLog(state, events, { kind: 'heal', text: `${actor.name} restores ${amount} HP to ${target.name}.`, targetUid: target.uid, amount })
    } else if (skill.kind === 'revive') {
      if (target.hp <= 0) {
        target.hp = Math.round(target.maxHp / 2)
        target.down = false
        pushLog(state, events, { kind: 'heal', text: `${actor.name} revives ${target.name}!`, targetUid: target.uid })
      }
    } else if (skill.kind === 'buff' || skill.kind === 'debuff') {
      const stat = skill.buffStat ?? 'atk'
      const delta = skill.kind === 'buff' ? 1 : -1
      target.buffs[stat] = { stage: Math.max(-1, Math.min(1, target.buffs[stat].stage + delta)), turns: 3 }
      pushLog(state, events, { kind: 'buff', text: `${target.name}'s ${stat === 'atk' ? 'attack' : stat === 'def' ? 'defence' : 'agility'} ${delta > 0 ? 'rises' : 'falls'}!`, targetUid: target.uid })
    } else if (skill.kind === 'status') {
      if (skill.id === 'patra') {
        target.status = undefined
        pushLog(state, events, { kind: 'heal', text: `${actor.name} clears ${target.name}'s ailment.`, targetUid: target.uid })
      } else if (skill.ailment && target.hp > 0 && rng(state) * 100 < skill.accuracy) {
        target.status = { kind: skill.ailment, turns: 3 }
        pushLog(state, events, { kind: 'status', text: `${target.name} is afflicted with ${skill.ailment}!`, targetUid: target.uid })
      } else {
        pushLog(state, events, { kind: 'miss', text: `${skill.name} fails to take hold on ${target.name}.`, targetUid: target.uid })
      }
    }
  }
  return false
}

function payCost(actor: Combatant, skill: Skill): boolean {
  if (skill.hpCostPct) {
    const cost = Math.max(1, Math.round(actor.maxHp * skill.hpCostPct / 100))
    if (actor.hp <= cost) return false
    actor.hp -= cost
  }
  if (skill.spCost > 0) {
    if (actor.sp < skill.spCost) return false
    actor.sp -= skill.spCost
  }
  return true
}

function afterAction(state: BattleState, events: BattleEvent[], actor: Combatant, earnedOneMore: boolean) {
  if (checkEnd(state, events)) return
  if (actor.side === 'party' && living(state.enemies).every((e) => e.down)) {
    state.phase = 'holdup'
    pushLog(state, events, { kind: 'holdup', text: 'Hold Up! Every shadow is down.' })
    return
  }
  if (earnedOneMore) {
    state.pendingOneMore = true
    state.phase = actor.side === 'party' ? 'player' : 'enemy'
    if (actor.side === 'party') state.stats.oneMores++
    pushLog(state, events, { kind: 'one-more', text: `${actor.name} gets One More!`, targetUid: actor.uid })
    return
  }
  advanceTurn(state, events)
}

const BASIC_ATTACK: Skill = { id: 'attack', name: 'Attack', kind: 'damage', element: 'phys', power: 48, spCost: 0, accuracy: 95, target: 'enemy', blurb: '' }
const GUN_ATTACK: Skill = { id: 'gun', name: 'Gun', kind: 'damage', element: 'gun', power: 52, spCost: 0, accuracy: 90, target: 'enemy', blurb: '' }

export function applyAction(input: BattleState, action: Action): { state: BattleState; events: BattleEvent[] } {
  const state = structuredClone(input)
  const events: BattleEvent[] = []
  if (state.phase === 'won' || state.phase === 'lost') return { state, events }
  const actor = activeCombatant(state)

  if (action.type === 'all-out' || action.type === 'spare') {
    if (state.phase !== 'holdup') return { state, events }
    if (action.type === 'all-out') {
      state.stats.allOuts++
      const attackers = living(state.party)
      const power = 55 + attackers.reduce((sum, c) => sum + c.stats.st, 0) / attackers.length
      pushLog(state, events, { kind: 'all-out', text: 'All-Out Attack!' })
      for (const enemy of living(state.enemies)) {
        const amount = Math.max(1, Math.round(power * (0.85 + rng(state) * 0.3) * (50 / (50 + enemy.stats.en)) * 1.4))
        enemy.hp = Math.max(0, enemy.hp - amount)
        state.stats.damageDealt += amount
        pushLog(state, events, { kind: 'damage', text: `${enemy.name} takes ${amount} from the All-Out Attack.`, targetUid: enemy.uid, amount })
      }
    } else {
      pushLog(state, events, { kind: 'info', text: 'The party lets the shadows scramble up.' })
    }
    for (const enemy of living(state.enemies)) enemy.down = false
    advanceTurn(state, events)
    return { state, events }
  }

  if (state.phase !== 'player') return { state, events }
  state.stats.turnsTaken++

  if (action.type === 'baton') {
    if (!state.pendingOneMore) return { state, events }
    const target = findCombatant(state, action.targetUid)
    if (!target || target.side !== 'party' || target.hp <= 0 || target.uid === actor.uid) return { state, events }
    if (state.actedUids.includes(target.uid)) return { state, events }
    if (!state.actedUids.includes(actor.uid)) state.actedUids.push(actor.uid)
    // The recipient takes their turn now, so drop their later queue slot.
    const laterSlot = state.queue.indexOf(target.uid, state.queueIndex + 1)
    if (laterSlot >= 0) state.queue.splice(laterSlot, 1)
    state.activeUid = target.uid
    state.pendingOneMore = false
    state.batonRank = Math.min(3, state.batonRank + 1)
    target.sp = Math.min(target.maxSp, target.sp + 10 * state.batonRank)
    pushLog(state, events, { kind: 'baton', text: `Baton Pass to ${target.name}! (Rank ${state.batonRank} — power up, SP restored)`, targetUid: target.uid })
    return { state, events }
  }

  if (action.type === 'guard') {
    actor.guarding = true
    actor.sp = Math.min(actor.maxSp, actor.sp + 5)
    pushLog(state, events, { kind: 'guard', text: `${actor.name} guards.`, targetUid: actor.uid })
    advanceTurn(state, events)
    return { state, events }
  }

  if (action.type === 'item') {
    if ((state.items[action.itemId] ?? 0) <= 0) return { state, events }
    const target = findCombatant(state, action.targetUid)
    if (!target) return { state, events }
    state.items[action.itemId]--
    if (action.itemId === 'medicine') {
      const amount = Math.min(target.maxHp - target.hp, 120)
      target.hp += amount
      pushLog(state, events, { kind: 'item', text: `${actor.name} uses Medicine on ${target.name} (+${amount} HP).`, targetUid: target.uid, amount })
    } else if (action.itemId === 'snuff-soul') {
      const amount = Math.min(target.maxSp - target.sp, 50)
      target.sp += amount
      pushLog(state, events, { kind: 'item', text: `${actor.name} uses Snuff Soul on ${target.name} (+${amount} SP).`, targetUid: target.uid, amount })
    } else if (action.itemId === 'revival-bead') {
      target.hp = Math.max(target.hp, Math.round(target.maxHp / 2))
      target.down = false
      pushLog(state, events, { kind: 'item', text: `${actor.name} revives ${target.name} with a Revival Bead!`, targetUid: target.uid })
    }
    afterAction(state, events, actor, false)
    return { state, events }
  }

  const skill = action.type === 'attack' ? BASIC_ATTACK : action.type === 'gun' ? GUN_ATTACK : SKILLS[action.skillId]
  if (!skill) return { state, events }
  if (action.type === 'skill' && !payCost(actor, skill)) {
    pushLog(state, events, { kind: 'info', text: `${actor.name} can't pay the cost of ${skill.name}.` })
    return { state, events }
  }
  const earned = executeSkill(state, events, actor, skill, action.targetUid)
  afterAction(state, events, actor, earned)
  return { state, events }
}

export function chooseEnemyAction(state: BattleState, enemy: Combatant): Action {
  const foes = living(state.party)
  const allies = living(state.enemies)
  const usable = enemy.skills.map((id) => SKILLS[id]).filter((s) => s && enemy.sp >= s.spCost && (!s.hpCostPct || enemy.hp > enemy.maxHp * s.hpCostPct / 100))
  // Heal a badly hurt ally sometimes.
  const hurt = allies.filter((a) => a.hp < a.maxHp * 0.4).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]
  const heal = usable.find((s) => s.kind === 'heal')
  if (hurt && heal && rng(state) < 0.6) return { type: 'skill', skillId: heal.id, targetUid: hurt.uid }
  // Occasional buff/debuff early.
  const supportSkill = usable.find((s) => s.kind === 'buff' || s.kind === 'debuff')
  if (supportSkill && state.round <= 2 && rng(state) < 0.3) {
    const target = supportSkill.kind === 'buff' ? enemy : foes[Math.floor(rng(state) * foes.length)]
    return { type: 'skill', skillId: supportSkill.id, targetUid: target.uid }
  }
  const damageSkills = usable.filter((s) => s.kind === 'damage' || s.kind === 'status')
  const weaknessSeek = state.difficulty === 'hard' ? 0.8 : state.difficulty === 'normal' ? 0.55 : 0.25
  if (damageSkills.length && rng(state) < weaknessSeek) {
    for (const skill of damageSkills) {
      if (!skill.element) continue
      const victim = foes.find((f) => !f.down && f.affinities[skill.element!] === 'weak')
      if (victim) return { type: 'skill', skillId: skill.id, targetUid: victim.uid }
    }
  }
  if (damageSkills.length && rng(state) < 0.85) {
    const skill = damageSkills[Math.floor(rng(state) * damageSkills.length)]
    const target = skill.target === 'allEnemies' ? undefined : foes[Math.floor(rng(state) * foes.length)]
    return { type: 'skill', skillId: skill.id, targetUid: target?.uid }
  }
  const target = foes[Math.floor(rng(state) * foes.length)]
  return { type: 'attack', targetUid: target.uid }
}

export function performEnemyTurn(input: BattleState): { state: BattleState; events: BattleEvent[] } {
  const state = structuredClone(input)
  const events: BattleEvent[] = []
  if (state.phase !== 'enemy') return { state, events }
  const actor = activeCombatant(state)
  const action = chooseEnemyAction(state, actor)
  if (action.type === 'skill') {
    const skill = SKILLS[action.skillId]
    if (skill && payCost(actor, skill)) {
      const earned = executeSkill(state, events, actor, skill, action.targetUid)
      afterAction(state, events, actor, earned)
      return { state, events }
    }
  }
  if (action.type === 'attack') {
    const earned = executeSkill(state, events, actor, BASIC_ATTACK, action.targetUid)
    afterAction(state, events, actor, earned)
    return { state, events }
  }
  advanceTurn(state, events)
  return { state, events }
}

export function randomEnemyTeam(seed: number, size: number, pool: string[]): string[] {
  let s = seed >>> 0
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  return Array.from({ length: size }, () => pool[Math.floor(next() * pool.length)])
}
