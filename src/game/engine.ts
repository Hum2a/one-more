import {
  AILMENT_ELEMENT, AILMENT_LABEL, ITEMS, JOKER_PERSONAS, PARTY_BY_ID, PERSONA_BY_ID, SHADOW_BY_ID, SKILLS, TECHNICAL_AGAINST,
  type Affinity, type Ailment, type BuffStat, type ChargeKind, type Element, type PersonaDef, type Personality, type Skill, type Stats, type UnitDef,
} from './data'

export type Side = 'party' | 'enemy'
export type Difficulty = 'easy' | 'normal' | 'hard'
export type DemandKind = 'money' | 'item' | 'recruit'
export type Phase = 'player' | 'enemy' | 'holdup' | 'won' | 'lost' | 'escaped'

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
  personality?: Personality
  tier: number
  fled?: boolean
  charge?: ChargeKind
  enraged?: boolean
  summonedAdds?: number
  chargingBossAttack?: boolean
  passives: string[]
  ammo: number
  maxAmmo: number
  gunPower: number
  barrier?: 'phys' | 'magic'
  discovered: Partial<Record<Element, Affinity | 'neutral'>>
  personaStock?: PersonaDef[]
  activePersonaId?: string
  personaAccent?: string
  personaGlyph?: string
  bonusSkills: string[]
}

export interface BattleEvent {
  kind: 'damage' | 'heal' | 'miss' | 'weak' | 'crit' | 'resist' | 'null' | 'drain' | 'repel' | 'down' | 'one-more' | 'baton' | 'holdup' | 'all-out' | 'buff' | 'status' | 'guard' | 'item' | 'info' | 'win' | 'lose' | 'technical' | 'negotiate' | 'charge' | 'summon' | 'switch' | 'escape' | 'instant' | 'barrier' | 'counter' | 'gun'
  text: string
  targetUid?: string
  amount?: number
  actorUid?: string
  element?: Element
  skillId?: string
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
  stats: { damageDealt: number; allOuts: number; turnsTaken: number; oneMores: number; yenEarned: number; negotiationsWon: number }
  bossWeakness?: Element
  battleId: string
  recruited: { shadowId: string; shadowName: string; skillId: string; ownerDefId: string }[]
  victoryYenAwarded?: boolean
  downShotUsed: boolean
  switchedUid?: string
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
  | { type: 'negotiate'; demand: DemandKind; targetUid: string }
  | { type: 'switch'; personaId: string }
  | { type: 'escape' }
  | { type: 'analyze'; targetUid: string }
  | { type: 'down-shot'; targetUid: string }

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
    boss: !!def.boss, personality: def.personality, tier: def.tier ?? 1,
    passives: [...(def.passives ?? [])], ammo: def.ammo ?? 0, maxAmmo: def.ammo ?? 0,
    gunPower: def.gunPower ?? 52, discovered: {}, bonusSkills: [],
    ...(def.id === 'joker' ? {
      personaStock: structuredClone(JOKER_PERSONAS), activePersonaId: 'arsene',
      personaAccent: JOKER_PERSONAS[0].accent, personaGlyph: JOKER_PERSONAS[0].glyph,
    } : {}),
  }
}

export function personaFromShadow(def: UnitDef): PersonaDef {
  return {
    id: def.id, name: def.name, role: def.role, stats: { ...def.stats },
    affinities: { ...def.affinities }, skills: def.skills.filter((id) => SKILLS[id]?.kind !== 'charge'),
    passives: [...(def.passives ?? [])], accent: def.accent, glyph: def.glyph,
  }
}

export interface CreateOptions {
  partyIds: string[]
  enemyIds: string[]
  difficulty?: Difficulty
  seed?: number
  carry?: Record<string, { hp: number; sp: number }>
  items?: Record<string, number>
  recruited?: BattleState['recruited']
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
  const recruited = structuredClone(opts.recruited ?? [])
  for (const card of recruited) {
    const owner = party.find((member) => member.defId === card.ownerDefId) ?? party[0]
    const joker = party.find((member) => member.defId === 'joker')
    const shadow = SHADOW_BY_ID[card.shadowId]
    if (joker?.personaStock && shadow && !joker.personaStock.some((persona) => persona.id === shadow.id)) {
      joker.personaStock.push(personaFromShadow(shadow))
    } else if (owner && !owner.skills.includes(card.skillId)) {
      owner.skills.push(card.skillId)
      owner.bonusSkills.push(card.skillId)
    }
  }
  const state: BattleState = {
    party, enemies, round: 1, queue: [], queueIndex: 0, activeUid: '', phase: 'player',
    pendingOneMore: false, batonRank: 0, actedUids: [],
    items: { ...Object.fromEntries(ITEMS.map((i) => [i.id, i.stock])), ...opts.items },
    difficulty, rngState: (opts.seed ?? 123456789) >>> 0, log: ['The shadows stir…'],
    stats: { damageDealt: 0, allOuts: 0, turnsTaken: 0, oneMores: 0, yenEarned: 0, negotiationsWon: 0 },
    bossWeakness: enemies.some((e) => e.defId === 'satan') ? 'fire' : undefined,
    battleId: `${opts.seed ?? 123456789}-${opts.enemyIds.join('.')}-${Date.now()}`,
    recruited, downShotUsed: false,
  }
  startRound(state, [])
  return state
}

export function allCombatants(state: BattleState): Combatant[] { return [...state.party, ...state.enemies] }
export function findCombatant(state: BattleState, uid: string): Combatant | undefined { return allCombatants(state).find((c) => c.uid === uid) }
export function activeCombatant(state: BattleState): Combatant { return findCombatant(state, state.activeUid) ?? state.party[0] }
export function living(list: Combatant[]): Combatant[] { return list.filter((c) => c.hp > 0 && !c.fled) }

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
    if (!state.victoryYenAwarded) {
      state.victoryYenAwarded = true
      const defeated = state.enemies.filter((e) => e.hp <= 0 && !e.fled)
      const reward = defeated.reduce((sum, e) => sum + battleYenFor(e, state.difficulty), 0)
      if (reward > 0) {
        state.stats.yenEarned += reward
        pushLog(state, events, { kind: 'negotiate', text: `The shadows leave behind ¥${reward.toLocaleString()}.`, amount: reward })
      }
    }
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
    if (unit && unit.hp > 0 && !unit.fled) break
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
      pushLog(state, events, { kind: 'info', text: 'Satan’s aura shifts…' })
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
  state.switchedUid = undefined
  // Passive regeneration at the start of the owner's turn.
  if (unit.passives.includes('regenerate-1') && unit.hp < unit.maxHp) {
    const amount = Math.min(unit.maxHp - unit.hp, Math.round(unit.maxHp * 0.04))
    unit.hp += amount
    pushLog(state, events, { kind: 'heal', text: `${unit.name}'s Regenerate restores ${amount} HP.`, targetUid: unit.uid, amount })
  }
  if (unit.passives.includes('invigorate-1') && unit.sp < unit.maxSp) {
    const amount = Math.min(unit.maxSp - unit.sp, 5)
    unit.sp += amount
    pushLog(state, events, { kind: 'heal', text: `${unit.name}'s Invigorate restores ${amount} SP.`, targetUid: unit.uid, amount })
  }
  // Status ticks at the start of the afflicted unit's turn.
  if (unit.status) {
    const { kind } = unit.status
    let skip = false
    if (kind === 'burn') {
      const dmg = Math.max(4, Math.round(unit.maxHp * 0.06))
      unit.hp = Math.max(1, unit.hp - dmg)
      pushLog(state, events, { kind: 'status', text: `${unit.name} is burned for ${dmg}.`, targetUid: unit.uid, amount: dmg })
    } else if (kind === 'despair') {
      const drain = Math.min(unit.sp, Math.max(5, Math.round(unit.maxSp * 0.12)))
      unit.sp -= drain
      pushLog(state, events, { kind: 'status', text: `${unit.name} sinks into despair and loses ${drain} SP.`, targetUid: unit.uid, amount: drain })
      if (unit.status.turns <= 1) {
        unit.hp = 0
        unit.status = undefined
        pushLog(state, events, { kind: 'status', text: `Despair claims ${unit.name}!`, targetUid: unit.uid })
        if (checkEnd(state, events)) return
        state.queueIndex++
        beginTurn(state, events)
        return
      }
    } else if (kind === 'sleep') {
      if (rng(state) < 0.55) {
        pushLog(state, events, { kind: 'status', text: `${unit.name} is fast asleep.`, targetUid: unit.uid })
        skip = true
      } else {
        pushLog(state, events, { kind: 'info', text: `${unit.name} wakes up!`, targetUid: unit.uid })
        unit.status = undefined
      }
    } else if (kind === 'fear') {
      const roll = rng(state)
      if (unit.side === 'enemy' && !unit.boss && roll < 0.3) {
        unit.fled = true
        unit.status = undefined
        pushLog(state, events, { kind: 'status', text: `${unit.name} flees in fear!`, targetUid: unit.uid })
        if (checkEnd(state, events)) return
        state.queueIndex++
        beginTurn(state, events)
        return
      }
      if (roll < 0.4) {
        pushLog(state, events, { kind: 'status', text: `${unit.name} is too afraid to move!`, targetUid: unit.uid })
        skip = true
      }
    } else if (kind === 'shock' || kind === 'freeze') {
      if (rng(state) < 0.45) {
        pushLog(state, events, { kind: 'status', text: `${unit.name} is ${kind === 'shock' ? 'shocked' : 'frozen'} and can't move!`, targetUid: unit.uid })
        skip = true
      }
    }
    if (unit.status) {
      unit.status.turns--
      if (unit.status.turns <= 0) {
        pushLog(state, events, { kind: 'info', text: `${unit.name} shakes off the ${AILMENT_LABEL[kind].toLowerCase()}.`, targetUid: unit.uid })
        unit.status = undefined
      }
    }
    if (skip) {
      state.queueIndex++
      beginTurn(state, events)
      return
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

export function effectiveAffinity(state: BattleState, target: Combatant, element: Element): Affinity | undefined {
  if (element === 'almighty') return undefined
  if (target.boss && state.bossWeakness === element) return 'weak'
  let affinity = target.affinities[element]
  if (target.passives.includes(`null-${element}`)) return 'null'
  if (target.passives.includes(`resist-${element}`)) {
    if (affinity === 'weak' || affinity === undefined) affinity = 'resist'
  }
  return affinity
}
function affinityOf(state: BattleState, target: Combatant, element: Element): Affinity | undefined {
  return effectiveAffinity(state, target, element)
}
function discover(state: BattleState, target: Combatant, element: Element) {
  if (target.side !== 'enemy') return
  target.discovered[element] = effectiveAffinity(state, target, element) ?? 'neutral'
}
export function analyzeTarget(state: BattleState, target: Combatant) {
  for (const element of ['phys', 'gun', 'fire', 'ice', 'elec', 'wind', 'psy', 'nuke', 'bless', 'curse'] as Element[]) discover(state, target, element)
}

interface HitResult { downed: boolean; crit: boolean; weak: boolean; technical: boolean }

export function battleYenFor(enemy: Combatant, difficulty: Difficulty): number {
  const base = enemy.boss ? 6000 : 260 + enemy.tier * 220
  return Math.round(base * (difficulty === 'easy' ? 0.85 : difficulty === 'hard' ? 1.3 : 1))
}

const NEGOTIATION_BASE: Record<Personality, Record<DemandKind, number>> = {
  timid: { money: 0.85, item: 0.7, recruit: 0.55 },
  gloomy: { money: 0.55, item: 0.75, recruit: 0.65 },
  upbeat: { money: 0.7, item: 0.85, recruit: 0.75 },
  irritable: { money: 0.45, item: 0.5, recruit: 0.35 },
}

export function negotiationChance(state: BattleState, target: Combatant, demand: DemandKind): number {
  if (target.boss || target.fled || target.hp <= 0) return 0
  const personality = target.personality ?? 'gloomy'
  const woundedBonus = (1 - target.hp / target.maxHp) * 0.15
  const difficulty = state.difficulty === 'easy' ? 0.1 : state.difficulty === 'hard' ? -0.1 : 0
  return Math.max(0.15, Math.min(0.95, NEGOTIATION_BASE[personality][demand] + woundedBonus + difficulty))
}

export function demandYen(state: BattleState, target: Combatant): number {
  return Math.round(battleYenFor(target, state.difficulty) * 1.6)
}

function maybeSatanaelThresholds(state: BattleState, events: BattleEvent[]) {
  const boss = state.enemies.find((e) => e.defId === 'satanael' && e.hp > 0)
  if (!boss) return
  const ratio = boss.hp / boss.maxHp
  const thresholds = [0.66, 0.33]
  while ((boss.summonedAdds ?? 0) < thresholds.length && ratio <= thresholds[boss.summonedAdds ?? 0]) {
    const addId = (boss.summonedAdds ?? 0) === 0 ? 'slime' : 'jack-frost'
    const add = makeCombatant(SHADOW_BY_ID[addId], 'enemy', state.enemies.length, state.difficulty)
    state.enemies.push(add)
    state.queue.splice(state.queueIndex + 1, 0, add.uid)
    boss.summonedAdds = (boss.summonedAdds ?? 0) + 1
    pushLog(state, events, { kind: 'summon', text: `Satanael calls another rebel — ${add.name} takes the field!`, targetUid: add.uid })
  }
  if (ratio <= 0.3 && !boss.enraged) {
    boss.enraged = true
    boss.buffs.atk = { stage: 1, turns: 99 }
    pushLog(state, events, { kind: 'buff', text: 'Satanael’s rebellion peaks — attack rises!', targetUid: boss.uid })
  }
}

interface DamageOptions { counter?: boolean; guaranteedDown?: boolean }

function dealDamage(state: BattleState, events: BattleEvent[], attacker: Combatant, target: Combatant, skill: Skill, multiplier = 1, opts: DamageOptions = {}): HitResult {
  const element = skill.element ?? 'phys'
  const result: HitResult = { downed: false, crit: false, weak: false, technical: false }
  const isPhysical = element === 'phys' || element === 'gun'
  // Accuracy / evasion
  let acc = skill.accuracy + (attacker.buffs.agi.stage - target.buffs.agi.stage) * 8
    + (attacker.stats.ag - target.stats.ag) * 0.4
  if (attacker.status?.kind === 'dizzy') acc -= 20
  if (attacker.status && ['confuse', 'rage', 'brainwash'].includes(attacker.status.kind)) acc -= 15
  if (attacker.status?.kind === 'fear') acc -= 10
  if (target.status && ['sleep', 'shock', 'freeze', 'dizzy'].includes(target.status.kind)) acc += 15
  if (target.passives.includes(`dodge-${element}`)) acc -= 30
  if (!isPhysical && element !== 'almighty' && target.passives.includes('angelic-grace')) acc -= 15
  if (target.guarding) acc -= 0 // guarding blocks knockdown, not the hit itself
  if (!opts.guaranteedDown && rng(state) * 100 > Math.max(20, Math.min(99, acc))) {
    pushLog(state, events, { kind: 'miss', text: `${attacker.name}'s ${skill.name} misses ${target.name}.`, targetUid: target.uid, actorUid: attacker.uid, element, skillId: skill.id })
    return result
  }
  discover(state, target, element)
  const affinity = element === 'almighty' ? undefined : affinityOf(state, target, element)
  if (affinity === 'null') {
    pushLog(state, events, { kind: 'null', text: `${target.name} nullifies ${skill.name}.`, targetUid: target.uid, actorUid: attacker.uid, element, skillId: skill.id })
    return result
  }
  const atkStat = isPhysical ? attacker.stats.st : attacker.stats.ma
  const power = skill.power * multiplier
  let damage = power * (0.75 + atkStat / 60) * (50 / (50 + target.stats.en))
  damage *= 1 + 0.4 * attacker.buffs.atk.stage
  damage *= 1 - 0.3 * target.buffs.def.stage
  if (attacker.side === 'party') damage *= 1 + 0.25 * state.batonRank
  if (attacker.status?.kind === 'rage' && isPhysical) damage *= 1.4
  if (target.status?.kind === 'rage') damage *= 1.25
  damage *= 0.9 + rng(state) * 0.2

  const technical = !!target.status && TECHNICAL_AGAINST[target.status.kind].includes(element)
  if (technical) { damage *= 1.8; result.technical = true }
  if (affinity === 'weak') { damage *= 1.5; result.weak = true }
  if (affinity === 'resist') damage *= 0.5

  let critChance = isPhysical ? 0.05 + attacker.stats.lu / 400 + (skill.critBonus ?? 0) : 0.02 + attacker.stats.lu / 600
  if (attacker.passives.includes('apt-pupil') && isPhysical) critChance += 0.1
  if (isPhysical && target.status && ['sleep', 'freeze', 'shock'].includes(target.status.kind)) critChance += 0.25
  if (attacker.status?.kind === 'rage' && isPhysical) critChance += 0.1
  result.crit = rng(state) < critChance
  if (result.crit) damage *= 1.5
  if (target.guarding) damage *= 0.5
  const amount = Math.max(1, Math.round(damage))

  // Barriers reflect one hit (Almighty and instant-kill ignore them).
  const barrierKind = isPhysical ? 'phys' : 'magic'
  if (element !== 'almighty' && target.barrier === barrierKind) {
    target.barrier = undefined
    attacker.hp = Math.max(0, attacker.hp - amount)
    pushLog(state, events, { kind: 'barrier', text: `${target.name}'s ${barrierKind === 'phys' ? 'Tetrakarn' : 'Makarakarn'} reflects ${skill.name} back at ${attacker.name} for ${amount}!`, targetUid: attacker.uid, actorUid: target.uid, amount, element, skillId: skill.id })
    return result
  }
  if (affinity === 'drain') {
    const healed = Math.min(target.maxHp - target.hp, amount)
    target.hp += healed
    pushLog(state, events, { kind: 'drain', text: `${target.name} drains ${skill.name} and recovers ${healed} HP.`, targetUid: target.uid, actorUid: attacker.uid, amount: healed, element, skillId: skill.id })
    return result
  }
  if (affinity === 'repel') {
    attacker.hp = Math.max(0, attacker.hp - amount)
    pushLog(state, events, { kind: 'repel', text: `${target.name} repels ${skill.name} back at ${attacker.name} for ${amount}!`, targetUid: attacker.uid, actorUid: target.uid, amount, element, skillId: skill.id })
    return result
  }

  const wasDown = target.down
  const wasAsleep = target.status?.kind === 'sleep'
  target.hp = Math.max(0, target.hp - amount)
  if (attacker.side === 'party') state.stats.damageDealt += amount
  const tags = [result.weak ? 'WEAK' : '', result.crit ? 'CRITICAL' : '', result.technical ? 'TECHNICAL' : '', affinity === 'resist' ? 'RESIST' : ''].filter(Boolean).join(' · ')
  pushLog(state, events, {
    kind: result.weak ? 'weak' : result.crit ? 'crit' : result.technical ? 'technical' : affinity === 'resist' ? 'resist' : 'damage',
    text: `${attacker.name} hits ${target.name} with ${skill.name} for ${amount}${tags ? ` (${tags})` : ''}.`,
    targetUid: target.uid, actorUid: attacker.uid, amount, element, skillId: skill.id,
  })
  if (wasAsleep && target.hp > 0) {
    target.status = undefined
    pushLog(state, events, { kind: 'info', text: `${target.name} wakes up!`, targetUid: target.uid })
  }

  maybeSatanaelThresholds(state, events)
  // Ailment rider (elemental skills can inflict their matching ailment)
  const ailment = skill.ailment ?? (['fire', 'elec', 'ice'].includes(element) ? (Object.keys(AILMENT_ELEMENT) as Ailment[]).find((a) => AILMENT_ELEMENT[a] === element) : undefined)
  const ailmentChance = skill.ailmentChance ?? 0.12
  if (ailment && target.hp > 0 && !target.status && rng(state) < ailmentChance) {
    target.status = { kind: ailment, turns: 3 }
    pushLog(state, events, { kind: 'status', text: `${target.name} is afflicted with ${AILMENT_LABEL[ailment]}!`, targetUid: target.uid, actorUid: attacker.uid, element })
  }

  if (target.hp > 0 && !wasDown && !target.guarding && (result.weak || result.crit || result.technical || opts.guaranteedDown)) {
    target.down = true
    result.downed = true
    pushLog(state, events, { kind: 'down', text: `${target.name} is knocked down!`, targetUid: target.uid, actorUid: attacker.uid })
  }
  // Counter passives answer physical/gun hits.
  if (!opts.counter && isPhysical && target.hp > 0 && attacker.hp > 0 && !target.down) {
    const counterChance = target.passives.includes('high-counter') ? 0.3 : target.passives.includes('counter') ? 0.15 : 0
    if (counterChance > 0 && rng(state) < counterChance) {
      const counterSkill: Skill = { id: 'counter-attack', name: target.passives.includes('high-counter') ? 'High Counter' : 'Counter', kind: 'damage', element: 'phys', power: target.passives.includes('high-counter') ? 58 : 44, spCost: 0, accuracy: 100, target: 'enemy', blurb: '' }
      pushLog(state, events, { kind: 'counter', text: `${target.name} counters!`, targetUid: target.uid, actorUid: target.uid })
      dealDamage(state, events, target, attacker, counterSkill, 1, { counter: true })
    }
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

function executeSkill(state: BattleState, events: BattleEvent[], actor: Combatant, skill: Skill, targetUid?: string, opts: DamageOptions = {}): boolean {
  // Returns true if a One More was earned.
  const targets = targetsFor(state, actor, skill, targetUid)
  if (skill.kind === 'damage') {
    const element = skill.element ?? 'phys'
    const chargeKind: ChargeKind = element === 'phys' || element === 'gun' ? 'phys' : 'magic'
    const boosted = actor.charge === chargeKind
    if (boosted) {
      actor.charge = undefined
      pushLog(state, events, { kind: 'charge', text: `${actor.name}'s ${chargeKind === 'phys' ? 'Charge' : 'Concentrate'} unleashes!`, targetUid: actor.uid })
    }
    let earned = false
    for (const target of targets) {
      const [minHits, maxHits] = skill.hits ?? [1, 1]
      const hitCount = minHits + Math.floor(rng(state) * (maxHits - minHits + 1))
      for (let hitIndex = 0; hitIndex < hitCount && target.hp > 0 && !target.fled; hitIndex++) {
        const hit = dealDamage(state, events, actor, target, skill, boosted ? 2.5 : 1, opts)
        if (hit.downed) earned = true
      }
    }
    return earned
  }
  if (skill.kind === 'charge' && skill.chargeKind) {
    actor.charge = skill.chargeKind
    pushLog(state, events, { kind: 'charge', text: `${actor.name} uses ${skill.name} — next ${skill.chargeKind === 'phys' ? 'physical' : 'magic'} attack deals 2.5× damage.`, targetUid: actor.uid })
    return false
  }
  if (skill.kind === 'instant') {
    const element = skill.element ?? 'bless'
    for (const target of targets) {
      if (target.hp <= 0 || target.fled) continue
      discover(state, target, element)
      const affinity = affinityOf(state, target, element)
      if (affinity === 'null' || affinity === 'drain') {
        pushLog(state, events, { kind: 'null', text: `${target.name} is untouched by ${skill.name}.`, targetUid: target.uid, actorUid: actor.uid, element, skillId: skill.id })
        continue
      }
      let chance = skill.instantChance ?? 0.4
      chance += (actor.stats.lu - target.stats.lu) * 0.004
      if (affinity === 'weak') chance += 0.2
      if (affinity === 'resist') chance -= 0.2
      if (target.boss) chance *= 0.25
      if (target.guarding) chance *= 0.5
      chance = Math.max(0.05, Math.min(0.9, chance))
      if (affinity === 'repel') {
        if (rng(state) < chance) {
          actor.hp = 0
          pushLog(state, events, { kind: 'instant', text: `${target.name} repels ${skill.name} — ${actor.name} is instantly defeated!`, targetUid: actor.uid, actorUid: target.uid, element, skillId: skill.id })
        } else {
          pushLog(state, events, { kind: 'repel', text: `${target.name} repels ${skill.name}, but ${actor.name} shakes it off.`, targetUid: actor.uid, actorUid: target.uid, element, skillId: skill.id })
        }
        continue
      }
      if (rng(state) < chance) {
        target.hp = 0
        target.down = false
        if (actor.side === 'party') state.stats.damageDealt += 0
        pushLog(state, events, { kind: 'instant', text: `${skill.name} instantly defeats ${target.name}!`, targetUid: target.uid, actorUid: actor.uid, element, skillId: skill.id })
        maybeSatanaelThresholds(state, events)
      } else {
        pushLog(state, events, { kind: 'miss', text: `${skill.name} fails to claim ${target.name}.`, targetUid: target.uid, actorUid: actor.uid, element, skillId: skill.id })
      }
    }
    return false
  }
  if (skill.kind === 'barrier' && skill.barrierKind) {
    for (const target of targets) {
      target.barrier = skill.barrierKind
      pushLog(state, events, { kind: 'barrier', text: `${actor.name} wraps ${target.name} in ${skill.name}.`, targetUid: target.uid, actorUid: actor.uid, skillId: skill.id })
    }
    return false
  }
  for (const target of targets) {
    if (skill.id === 'dekaja') {
      for (const key of ['atk', 'def', 'agi'] as BuffStat[]) if (target.buffs[key].stage > 0) target.buffs[key] = { stage: 0, turns: 0 }
      pushLog(state, events, { kind: 'buff', text: `${actor.name}'s Dekaja strips ${target.name}'s boosts.`, targetUid: target.uid, actorUid: actor.uid, skillId: skill.id })
    } else if (skill.id === 'dekunda') {
      for (const key of ['atk', 'def', 'agi'] as BuffStat[]) if (target.buffs[key].stage < 0) target.buffs[key] = { stage: 0, turns: 0 }
      pushLog(state, events, { kind: 'buff', text: `${actor.name}'s Dekunda clears ${target.name}'s drops.`, targetUid: target.uid, actorUid: actor.uid, skillId: skill.id })
    } else if (skill.kind === 'heal') {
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
      if (skill.id === 'patra' || skill.id === 'amrita-drop') {
        target.status = undefined
        pushLog(state, events, { kind: 'heal', text: `${actor.name} clears ${target.name}'s ailment.`, targetUid: target.uid })
      } else if (skill.ailment && target.hp > 0 && !target.status && rng(state) * 100 < skill.accuracy + (actor.stats.lu - target.stats.lu) * 0.4) {
        target.status = { kind: skill.ailment, turns: 3 }
        pushLog(state, events, { kind: 'status', text: `${target.name} is afflicted with ${AILMENT_LABEL[skill.ailment]}!`, targetUid: target.uid, actorUid: actor.uid, skillId: skill.id })
      } else {
        pushLog(state, events, { kind: 'miss', text: `${skill.name} fails to take hold on ${target.name}.`, targetUid: target.uid })
      }
    }
  }
  return false
}

export function skillCosts(actor: Combatant, skill: Skill): { hp: number; sp: number } {
  const hp = skill.hpCostPct ? Math.max(1, Math.round(actor.maxHp * skill.hpCostPct / 100 * (actor.passives.includes('arms-master') ? 0.5 : 1))) : 0
  const sp = skill.spCost > 0 ? Math.max(1, Math.round(skill.spCost * (actor.passives.includes('spell-master') ? 0.5 : 1))) : 0
  return { hp, sp }
}
function payCost(actor: Combatant, skill: Skill): boolean {
  const cost = skillCosts(actor, skill)
  if (cost.hp > 0 && actor.hp <= cost.hp) return false
  if (cost.sp > 0 && actor.sp < cost.sp) return false
  actor.hp -= cost.hp
  actor.sp -= cost.sp
  return true
}
export function escapeChance(state: BattleState): number {
  if (living(state.enemies).some((e) => e.boss)) return 0
  const partyAgi = living(state.party).reduce((sum, c) => sum + effectiveAgility(c), 0) / Math.max(1, living(state.party).length)
  const enemyAgi = living(state.enemies).reduce((sum, c) => sum + effectiveAgility(c), 0) / Math.max(1, living(state.enemies).length)
  const diff = state.difficulty === 'easy' ? 0.1 : state.difficulty === 'hard' ? -0.1 : 0
  return Math.max(0.25, Math.min(0.9, 0.55 + (partyAgi - enemyAgi) * 0.01 + diff))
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

function randomOf<T>(state: BattleState, list: T[]): T { return list[Math.floor(rng(state) * list.length)] }

/** Ailments that hijack the chosen action. Returns true if the turn was consumed. */
function forcedAilmentAction(state: BattleState, events: BattleEvent[], actor: Combatant): boolean {
  const kind = actor.status?.kind
  if (!kind || !['rage', 'brainwash', 'confuse'].includes(kind)) return false
  const foes = living(actor.side === 'party' ? state.enemies : state.party)
  const everyone = living(allCombatants(state)).filter((c) => c.uid !== actor.uid)
  if (kind === 'rage') {
    if (!foes.length) return false
    const target = randomOf(state, foes)
    pushLog(state, events, { kind: 'status', text: `${actor.name} is enraged and lashes out at ${target.name}!`, targetUid: target.uid, actorUid: actor.uid })
    const earned = executeSkill(state, events, actor, BASIC_ATTACK, target.uid)
    afterAction(state, events, actor, earned)
    return true
  }
  if (kind === 'brainwash') {
    if (!everyone.length) return false
    const target = randomOf(state, everyone)
    pushLog(state, events, { kind: 'status', text: `${actor.name} is brainwashed and turns on ${target.name}!`, targetUid: target.uid, actorUid: actor.uid })
    const earned = executeSkill(state, events, actor, BASIC_ATTACK, target.uid)
    afterAction(state, events, actor, earned)
    return true
  }
  // confuse
  const roll = rng(state)
  if (roll < 0.35) {
    if (actor.side === 'party') {
      const lost = Math.min(state.stats.yenEarned, 300 + Math.floor(rng(state) * 700))
      state.stats.yenEarned -= lost
      pushLog(state, events, { kind: 'status', text: `Confused, ${actor.name} throws away ¥${lost.toLocaleString()}!`, targetUid: actor.uid, actorUid: actor.uid, amount: lost })
    } else {
      const gained = 300 + Math.floor(rng(state) * 700)
      state.stats.yenEarned += gained
      pushLog(state, events, { kind: 'status', text: `Confused, ${actor.name} throws ¥${gained.toLocaleString()} at the party!`, targetUid: actor.uid, actorUid: actor.uid, amount: gained })
    }
    advanceTurn(state, events)
    return true
  }
  if (roll < 0.6 || !everyone.length) {
    pushLog(state, events, { kind: 'status', text: `${actor.name} is confused and does nothing.`, targetUid: actor.uid, actorUid: actor.uid })
    advanceTurn(state, events)
    return true
  }
  const target = randomOf(state, everyone)
  pushLog(state, events, { kind: 'status', text: `${actor.name} is confused and attacks ${target.name}!`, targetUid: target.uid, actorUid: actor.uid })
  const earned = executeSkill(state, events, actor, BASIC_ATTACK, target.uid)
  afterAction(state, events, actor, earned)
  return true
}

export function switchPersona(state: BattleState, events: BattleEvent[], actor: Combatant, personaId: string): boolean {
  if (actor.defId !== 'joker' || !actor.personaStock) return false
  if (state.switchedUid === actor.uid) return false
  const persona = actor.personaStock.find((entry) => entry.id === personaId) ?? PERSONA_BY_ID[personaId]
  if (!persona || actor.activePersonaId === persona.id) return false
  actor.activePersonaId = persona.id
  actor.persona = persona.name
  actor.role = persona.role
  actor.stats = { ...persona.stats }
  actor.affinities = { ...persona.affinities }
  actor.skills = [...persona.skills, ...actor.bonusSkills.filter((id) => !persona.skills.includes(id))]
  actor.passives = [...persona.passives]
  actor.personaAccent = persona.accent
  actor.personaGlyph = persona.glyph
  actor.charge = undefined
  actor.barrier = undefined
  state.switchedUid = actor.uid
  pushLog(state, events, { kind: 'switch', text: `Joker switches Persona to ${persona.name}!`, targetUid: actor.uid, actorUid: actor.uid })
  return true
}

export function applyAction(input: BattleState, action: Action): { state: BattleState; events: BattleEvent[] } {
  const state = structuredClone(input)
  const events: BattleEvent[] = []
  if (state.phase === 'won' || state.phase === 'lost' || state.phase === 'escaped') return { state, events }
  const actor = activeCombatant(state)

  if (action.type === 'all-out' || action.type === 'spare' || action.type === 'negotiate') {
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
    } else if (action.type === 'negotiate') {
      const target = findCombatant(state, action.targetUid)
      if (!target || target.side !== 'enemy' || target.boss || target.hp <= 0 || target.fled) return { state, events }
      const chance = negotiationChance(state, target, action.demand)
      if (rng(state) < chance) {
        state.stats.negotiationsWon++
        target.fled = true
        target.down = false
        if (action.demand === 'money') {
          const yen = Math.round(demandYen(state, target) * (0.85 + rng(state) * 0.45))
          state.stats.yenEarned += yen
          pushLog(state, events, { kind: 'negotiate', text: `${target.name} hands over ¥${yen.toLocaleString()} and slips away.`, targetUid: target.uid, amount: yen })
        } else if (action.demand === 'item') {
          const loot = ['medicine', 'medicine', 'snuff-soul', 'amrita-soda', 'life-ointment', 'soul-food', 'revival-bead']
          const itemId = loot[Math.floor(rng(state) * loot.length)]
          state.items[itemId] = (state.items[itemId] ?? 0) + 1
          const item = ITEMS.find((i) => i.id === itemId)
          pushLog(state, events, { kind: 'negotiate', text: `${target.name} gives up a ${item?.name ?? 'gift'} and slips away.`, targetUid: target.uid })
        } else {
          const owner = state.party.find((member) => member.defId === 'joker' && member.hp > 0) ?? actor
          const candidates = target.skills.filter((skillId) => !owner.skills.includes(skillId) && SKILLS[skillId]?.kind !== 'charge')
          const joker = state.party.find((member) => member.defId === 'joker')
          if (joker?.personaStock && !joker.personaStock.some((persona) => persona.id === target.defId) && !state.recruited.some((card) => card.shadowId === target.defId)) {
            const skillId = candidates[0] ?? target.skills[0]
            joker.personaStock.push(personaFromShadow(SHADOW_BY_ID[target.defId]))
            state.recruited.push({ shadowId: target.defId, shadowName: target.name, skillId, ownerDefId: 'joker' })
            pushLog(state, events, { kind: 'negotiate', text: `${target.name} joins Joker's Persona stock! Switch to it from the Persona menu.`, targetUid: target.uid })
          } else if (candidates.length && !state.recruited.some((card) => card.shadowId === target.defId)) {
            const skillId = candidates[Math.floor(rng(state) * candidates.length)]
            owner.skills.push(skillId)
            owner.bonusSkills.push(skillId)
            state.recruited.push({ shadowId: target.defId, shadowName: target.name, skillId, ownerDefId: owner.defId })
            pushLog(state, events, { kind: 'negotiate', text: `${target.name} becomes a Persona card! ${owner.name} gains ${SKILLS[skillId].name} for this run.`, targetUid: target.uid })
          } else {
            const yen = demandYen(state, target)
            state.stats.yenEarned += yen
            pushLog(state, events, { kind: 'negotiate', text: `${target.name} already lent its power, so it leaves ¥${yen.toLocaleString()} instead.`, targetUid: target.uid, amount: yen })
          }
        }
        for (const enemy of living(state.enemies)) enemy.down = false
        advanceTurn(state, events)
        return { state, events }
      }
      pushLog(state, events, { kind: 'negotiate', text: `${target.name} refuses! The shadows scramble up angry.`, targetUid: target.uid })
      for (const enemy of living(state.enemies)) enemy.down = false
      if (target.personality === 'irritable') target.buffs.atk = { stage: 1, turns: 3 }
      const freeTurns = living(state.enemies).map((enemy) => enemy.uid)
      state.queue.splice(state.queueIndex + 1, 0, ...freeTurns)
      advanceTurn(state, events)
      return { state, events }
    } else {
      pushLog(state, events, { kind: 'info', text: 'The party lets the shadows scramble up.' })
    }
    for (const enemy of living(state.enemies)) enemy.down = false
    advanceTurn(state, events)
    return { state, events }
  }

  if (state.phase !== 'player') return { state, events }
  if (action.type === 'analyze') {
    const target = findCombatant(state, action.targetUid)
    if (target && target.side === 'enemy') {
      analyzeTarget(state, target)
      const weak = Object.entries(target.discovered).filter(([, v]) => v === 'weak').map(([k]) => k)
      pushLog(state, events, { kind: 'info', text: `Analysis: ${target.name}${weak.length ? ` is weak to ${weak.join(', ')}` : ' has no obvious weakness'}.`, targetUid: target.uid, actorUid: actor.uid })
    }
    return { state, events }
  }
  if (action.type === 'switch') {
    switchPersona(state, events, actor, action.personaId)
    return { state, events }
  }
  state.stats.turnsTaken++
  if (forcedAilmentAction(state, events, actor)) return { state, events }
  if (action.type === 'escape') {
    const chance = escapeChance(state)
    if (chance <= 0) {
      pushLog(state, events, { kind: 'info', text: 'There is no escaping a boss!' })
      state.stats.turnsTaken--
      return { state, events }
    }
    if (rng(state) < chance) {
      state.phase = 'escaped'
      pushLog(state, events, { kind: 'escape', text: 'The party slips away into the dark…', actorUid: actor.uid })
    } else {
      pushLog(state, events, { kind: 'escape', text: 'Couldn’t escape!', actorUid: actor.uid })
      advanceTurn(state, events)
    }
    return { state, events }
  }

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
    state.switchedUid = undefined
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
    else if (action.itemId === 'amrita-soda') {
      target.status = undefined
      pushLog(state, events, { kind: 'item', text: `${actor.name} uses Amrita Soda on ${target.name}; the ailment clears.`, targetUid: target.uid })
    } else if (action.itemId === 'life-ointment') {
      const amount = target.maxHp - target.hp
      target.hp = target.maxHp
      pushLog(state, events, { kind: 'item', text: `${actor.name} uses Life Ointment on ${target.name} (+${amount} HP).`, targetUid: target.uid, amount })
    } else if (action.itemId === 'soul-food') {
      const amount = Math.min(target.maxSp - target.sp, 100)
      target.sp += amount
      pushLog(state, events, { kind: 'item', text: `${actor.name} uses Soul Food on ${target.name} (+${amount} SP).`, targetUid: target.uid, amount })
    }
    afterAction(state, events, actor, false)
    return { state, events }
  }

  if (action.type === 'gun' || action.type === 'down-shot') {
    if (action.type === 'down-shot' && state.downShotUsed) {
      pushLog(state, events, { kind: 'info', text: 'Down Shot has already been used this battle.' })
      return { state, events }
    }
    if (actor.ammo <= 0) {
      pushLog(state, events, { kind: 'info', text: `${actor.name} is out of ammo!` })
      return { state, events }
    }
    actor.ammo--
    if (action.type === 'down-shot') state.downShotUsed = true
    const gunSkill: Skill = { ...GUN_ATTACK, name: action.type === 'down-shot' ? 'Down Shot' : 'Gun', power: actor.gunPower }
    pushLog(state, events, { kind: 'gun', text: `${actor.name} fires${action.type === 'down-shot' ? ' a Down Shot' : ''}! (${actor.ammo} ammo left)`, actorUid: actor.uid, targetUid: action.targetUid, element: 'gun' })
    const earned = executeSkill(state, events, actor, gunSkill, action.targetUid, { guaranteedDown: action.type === 'down-shot' })
    afterAction(state, events, actor, earned)
    return { state, events }
  }
  const skill = action.type === 'attack' ? BASIC_ATTACK : action.type === 'skill' ? SKILLS[action.skillId] : undefined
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
  if (enemy.defId === 'satanael' && enemy.chargingBossAttack) return { type: 'skill', skillId: 'megidolaon' }
  if (enemy.defId === 'satanael' && state.round % 3 === 0 && !enemy.chargingBossAttack && rng(state) < 0.75) {
    const concentrate = usable.find((s) => s.id === 'concentrate')
    if (concentrate) return { type: 'skill', skillId: concentrate.id, targetUid: enemy.uid }
  }
  const chargeSkill = usable.find((s) => s.kind === 'charge' && enemy.charge !== s.chargeKind)
  if (chargeSkill && state.round > 1 && rng(state) < 0.22) return { type: 'skill', skillId: chargeSkill.id, targetUid: enemy.uid }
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
  const barrierSkill = usable.find((s) => s.kind === 'barrier' && !enemy.barrier)
  if (barrierSkill && state.round <= 2 && rng(state) < 0.25) return { type: 'skill', skillId: barrierSkill.id, targetUid: enemy.uid }
  const damageSkills = usable.filter((s) => s.kind === 'damage' || s.kind === 'status' || s.kind === 'instant')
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
  if (forcedAilmentAction(state, events, actor)) return { state, events }
  const action = chooseEnemyAction(state, actor)
  if (action.type === 'skill') {
    const skill = SKILLS[action.skillId]
    if (skill && payCost(actor, skill)) {
      if (actor.defId === 'satanael' && skill.id === 'concentrate') { actor.chargingBossAttack = true; pushLog(state, events, { kind: 'charge', text: 'Satanael is gathering power — guard through the next blast!', targetUid: actor.uid }) }
      if (actor.defId === 'satanael' && skill.id === 'megidolaon') actor.chargingBossAttack = false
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


export interface Wallet { yen: number; items: Record<string, number> }
export function defaultWallet(): Wallet {
  return { yen: 2500, items: Object.fromEntries(ITEMS.map((item) => [item.id, item.stock])) }
}
export function normalizeWallet(value: unknown): Wallet {
  const fallback = defaultWallet()
  if (!value || typeof value !== 'object') return fallback
  const raw = value as Partial<Wallet>
  const items = { ...fallback.items }
  if (raw.items && typeof raw.items === 'object') {
    for (const item of ITEMS) {
      const count = (raw.items as Record<string, unknown>)[item.id]
      if (typeof count === 'number' && Number.isFinite(count)) items[item.id] = Math.max(0, Math.floor(count))
    }
  }
  return { yen: typeof raw.yen === 'number' && Number.isFinite(raw.yen) ? Math.max(0, Math.floor(raw.yen)) : fallback.yen, items }
}
export function buyItem(wallet: Wallet, itemId: string): Wallet {
  const item = ITEMS.find((entry) => entry.id === itemId)
  if (!item || wallet.yen < item.price) return wallet
  return { yen: wallet.yen - item.price, items: { ...wallet.items, [itemId]: (wallet.items[itemId] ?? 0) + 1 } }
}
