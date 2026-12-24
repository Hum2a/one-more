export type Element = 'phys' | 'gun' | 'fire' | 'ice' | 'elec' | 'wind' | 'psy' | 'nuke' | 'bless' | 'curse' | 'almighty'
export type Affinity = 'weak' | 'resist' | 'null' | 'drain' | 'repel'
export type Ailment = 'burn' | 'shock' | 'freeze' | 'dizzy' | 'sleep' | 'confuse' | 'fear' | 'despair' | 'rage' | 'brainwash'
export type BuffStat = 'atk' | 'def' | 'agi'
export type TargetKind = 'enemy' | 'allEnemies' | 'ally' | 'allAllies' | 'self'
export type Personality = 'timid' | 'gloomy' | 'upbeat' | 'irritable'
export type ChargeKind = 'phys' | 'magic'

/** Bump when skill, persona, shadow or item data changes. Stamped onto every battle. */
export const CONTENT_VERSION = 'sim-2'

export const ELEMENT_LABEL: Record<Element, string> = {
  phys: 'Physical', gun: 'Gun', fire: 'Fire', ice: 'Ice', elec: 'Electric', wind: 'Wind',
  psy: 'Psychic', nuke: 'Nuclear', bless: 'Bless', curse: 'Curse', almighty: 'Almighty',
}

export interface Stats { st: number; ma: number; en: number; ag: number; lu: number }

export interface Skill {
  id: string
  name: string
  kind: 'damage' | 'heal' | 'buff' | 'debuff' | 'status' | 'revive' | 'charge' | 'instant' | 'barrier' | 'passive'
  element?: Element
  power: number
  spCost: number
  hpCostPct?: number
  accuracy: number
  target: TargetKind
  critBonus?: number
  ailment?: Ailment
  ailmentChance?: number
  buffStat?: BuffStat
  hits?: [number, number]
  chargeKind?: ChargeKind
  instantChance?: number
  barrierKind?: 'phys' | 'magic'
  passive?: string
  blurb: string
}

const dmg = (id: string, name: string, element: Element, power: number, spCost: number, blurb: string, extra: Partial<Skill> = {}): Skill => ({
  id, name, kind: 'damage', element, power, spCost, accuracy: 96, target: 'enemy', blurb, ...extra,
})
const phys = (id: string, name: string, power: number, hpCostPct: number, blurb: string, extra: Partial<Skill> = {}): Skill => ({
  id, name, kind: 'damage', element: 'phys', power, spCost: 0, hpCostPct, accuracy: 92, target: 'enemy', blurb, ...extra,
})
const support = (id: string, name: string, kind: Skill['kind'], spCost: number, target: TargetKind, blurb: string, extra: Partial<Skill> = {}): Skill => ({
  id, name, kind, power: 0, spCost, accuracy: 100, target, blurb, ...extra,
})

export const SKILLS: Record<string, Skill> = Object.fromEntries([
  dmg('eiha', 'Eiha', 'curse', 46, 4, 'A light curse strike on one foe.'),
  dmg('eiga', 'Eiga', 'curse', 72, 8, 'A heavier curse strike on one foe.'),
  dmg('maeiga', 'Maeiga', 'curse', 58, 14, 'Curse damage to every foe.', { target: 'allEnemies' }),
  phys('cleave', 'Cleave', 62, 6, 'A committed slash that costs some HP.'),
  phys('dream-needle', 'Dream Needle', 54, 8, 'A needle strike that can leave a foe dizzy.', { ailment: 'dizzy', ailmentChance: 0.3 }),
  dmg('zio', 'Zio', 'elec', 46, 4, 'A light electric strike; may shock.'),
  dmg('zionga', 'Zionga', 'elec', 72, 8, 'A heavier electric strike; may shock.'),
  dmg('mazio', 'Mazio', 'elec', 40, 10, 'Electric damage to every foe.', { target: 'allEnemies' }),
  phys('lunge', 'Lunge', 58, 6, 'A reckless charge paid for in HP.'),
  phys('assault-dive', 'Assault Dive', 78, 11, 'A diving strike with real weight behind it.'),
  dmg('agi', 'Agi', 'fire', 46, 4, 'A light fire strike; may burn.'),
  dmg('agilao', 'Agilao', 'fire', 72, 8, 'A heavier fire strike; may burn.'),
  dmg('maragi', 'Maragi', 'fire', 40, 10, 'Fire damage to every foe.', { target: 'allEnemies' }),
  support('dormina', 'Dormina', 'status', 5, 'enemy', 'A drowsy hex that can put one foe to sleep.', { ailment: 'sleep', ailmentChance: 0.65, accuracy: 88 }),
  dmg('garu', 'Garu', 'wind', 46, 4, 'A light wind strike on one foe.'),
  dmg('garula', 'Garula', 'wind', 72, 8, 'A heavier wind strike on one foe.'),
  dmg('magaru', 'Magaru', 'wind', 40, 10, 'Wind damage to every foe.', { target: 'allEnemies' }),
  support('dia', 'Dia', 'heal', 3, 'ally', 'Restores a modest amount of HP to an ally.', { power: 90 }),
  support('diarama', 'Diarama', 'heal', 6, 'ally', 'Restores a solid amount of HP to an ally.', { power: 170 }),
  support('media', 'Media', 'heal', 7, 'allAllies', 'Restores some HP to the whole party.', { power: 80 }),
  support('mediarama', 'Mediarama', 'heal', 12, 'allAllies', 'Restores a solid amount of HP to the whole party.', { power: 140 }),
  dmg('bufu', 'Bufu', 'ice', 46, 4, 'A light ice strike; may freeze.'),
  dmg('bufula', 'Bufula', 'ice', 72, 8, 'A heavier ice strike; may freeze.'),
  dmg('mabufu', 'Mabufu', 'ice', 40, 10, 'Ice damage to every foe.', { target: 'allEnemies' }),
  phys('vicious-strike', 'Vicious Strike', 52, 10, 'A sweeping strike against every foe.', { target: 'allEnemies' }),
  dmg('frei', 'Frei', 'nuke', 46, 4, 'A light nuclear strike on one foe.'),
  dmg('freila', 'Freila', 'nuke', 72, 8, 'A heavier nuclear strike on one foe.'),
  dmg('mafrei', 'Mafrei', 'nuke', 40, 10, 'Nuclear damage to every foe.', { target: 'allEnemies' }),
  dmg('psi', 'Psi', 'psy', 46, 4, 'A light psychic strike on one foe.'),
  dmg('psio', 'Psio', 'psy', 72, 8, 'A heavier psychic strike on one foe.'),
  dmg('mapsi', 'Mapsi', 'psy', 40, 10, 'Psychic damage to every foe.', { target: 'allEnemies' }),
  dmg('triple-down', 'Triple Down', 'gun', 27, 12, 'Three bursts of gunfire at every foe.', { target: 'allEnemies', accuracy: 90, hits: [3, 3] }),
  dmg('kouha', 'Kouha', 'bless', 46, 4, 'A light bless strike on one foe.'),
  dmg('kouga', 'Kouga', 'bless', 72, 8, 'A heavier bless strike on one foe.'),
  dmg('makouha', 'Makouha', 'bless', 40, 10, 'Bless damage to every foe.', { target: 'allEnemies' }),
  support('tarukaja', 'Tarukaja', 'buff', 8, 'ally', 'Raises one ally’s attack for three turns.', { buffStat: 'atk' }),
  support('rakukaja', 'Rakukaja', 'buff', 8, 'ally', 'Raises one ally’s defence for three turns.', { buffStat: 'def' }),
  support('sukukaja', 'Sukukaja', 'buff', 8, 'ally', 'Raises one ally’s agility for three turns.', { buffStat: 'agi' }),
  support('tarunda', 'Tarunda', 'debuff', 8, 'enemy', 'Lowers one foe’s attack for three turns.', { buffStat: 'atk' }),
  support('rakunda', 'Rakunda', 'debuff', 8, 'enemy', 'Lowers one foe’s defence for three turns.', { buffStat: 'def' }),
  support('sukunda', 'Sukunda', 'debuff', 8, 'enemy', 'Lowers one foe’s agility for three turns.', { buffStat: 'agi' }),
  support('patra', 'Patra', 'status', 4, 'ally', 'Clears a status ailment from an ally.'),
  support('recarm', 'Recarm', 'revive', 8, 'ally', 'Brings a fallen ally back at half HP.'),
  support('charge', 'Charge', 'charge', 15, 'self', 'Next physical attack deals 2.5× damage.', { chargeKind: 'phys' }),
  support('concentrate', 'Concentrate', 'charge', 15, 'self', 'Next magic attack deals 2.5× damage.', { chargeKind: 'magic' }),
  phys('double-fangs', 'Double Fangs', 34, 7, 'Two quick physical strikes on one foe.', { hits: [2, 2] }),
  phys('kill-rush', 'Kill Rush', 30, 9, 'One to three rushing strikes on one foe.', { hits: [1, 3], critBonus: 0.04 }),
  phys('tempest-slash', 'Tempest Slash', 24, 11, 'Three to five elegant slashes on one foe.', { hits: [3, 5], critBonus: 0.03 }),
  phys('swift-strike', 'Swift Strike', 20, 12, 'Three to four light strikes against every foe.', { target: 'allEnemies', hits: [3, 4] }),
  phys('rampage', 'Rampage', 26, 13, 'One to three wild strikes against every foe.', { target: 'allEnemies', hits: [1, 3] }),
  dmg('eigaon', 'Eigaon', 'curse', 96, 12, 'A severe curse strike on one foe.'),
  dmg('die-for-me', 'Die for Me!', 'curse', 82, 22, 'Severe curse damage to every foe.', { target: 'allEnemies' }),
  dmg('megidolaon', 'Megidolaon', 'almighty', 92, 30, 'Severe almighty damage to every foe.', { target: 'allEnemies' }),
  dmg('one-shot-kill', 'One-shot Kill', 'gun', 78, 14, 'A precise gunshot with a high critical rate.', { critBonus: 0.22, accuracy: 88 }),

  support('hama', 'Hama', 'instant', 8, 'enemy', 'Bless light that can instantly defeat one foe.', { element: 'bless', instantChance: 0.4, accuracy: 100 }),
  support('hamaon', 'Hamaon', 'instant', 15, 'enemy', 'Bless light with a high instant-defeat chance.', { element: 'bless', instantChance: 0.6, accuracy: 100 }),
  support('mahama', 'Mahama', 'instant', 18, 'allEnemies', 'Bless light that can instantly defeat every foe.', { element: 'bless', instantChance: 0.35, accuracy: 100 }),
  support('mudo', 'Mudo', 'instant', 8, 'enemy', 'A curse that can instantly defeat one foe.', { element: 'curse', instantChance: 0.4, accuracy: 100 }),
  support('mudoon', 'Mudoon', 'instant', 15, 'enemy', 'A curse with a high instant-defeat chance.', { element: 'curse', instantChance: 0.6, accuracy: 100 }),
  support('mamudo', 'Mamudo', 'instant', 18, 'allEnemies', 'A curse that can instantly defeat every foe.', { element: 'curse', instantChance: 0.35, accuracy: 100 }),
  dmg('megidola', 'Megidola', 'almighty', 78, 24, 'Heavy almighty damage to one foe; nothing resists it.'),
  support('tetrakarn', 'Tetrakarn', 'barrier', 24, 'ally', 'Reflects the next physical or gun attack on an ally.', { barrierKind: 'phys' }),
  support('makarakarn', 'Makarakarn', 'barrier', 24, 'ally', 'Reflects the next magic attack on an ally.', { barrierKind: 'magic' }),
  support('dekaja', 'Dekaja', 'debuff', 10, 'allEnemies', 'Strips stat boosts from every foe.'),
  support('dekunda', 'Dekunda', 'buff', 10, 'allAllies', 'Clears stat drops from the whole party.'),
  support('amrita-drop', 'Amrita Drop', 'status', 6, 'ally', 'Cures one ally of every ailment.'),
  support('pulina', 'Pulinpa', 'status', 5, 'enemy', 'A bewildering wave that can confuse one foe.', { ailment: 'confuse', ailmentChance: 0.6, accuracy: 88 }),
  support('evil-touch', 'Evil Touch', 'status', 5, 'enemy', 'A dreadful touch that can inflict fear.', { ailment: 'fear', ailmentChance: 0.6, accuracy: 88 }),
  support('ghastly-wail', 'Ghastly Wail', 'status', 8, 'allEnemies', 'A hollow wail that can plunge foes into despair.', { ailment: 'despair', ailmentChance: 0.45, accuracy: 82 }),
  support('taunt', 'Taunt', 'status', 5, 'enemy', 'Provokes one foe into a blind rage.', { ailment: 'rage', ailmentChance: 0.6, accuracy: 88 }),
  support('brain-jack', 'Brain Jack', 'status', 6, 'enemy', 'Hijacks one foe’s actions for a while.', { ailment: 'brainwash', ailmentChance: 0.5, accuracy: 85 }),
  support('dormina-all', 'Lullaby', 'status', 9, 'allEnemies', 'A heavy lullaby that can put every foe to sleep.', { ailment: 'sleep', ailmentChance: 0.5, accuracy: 82 }),
  dmg('riot-gun', 'Riot Gun', 'gun', 82, 16, 'Severe gun damage to one foe.', { accuracy: 90 }),
  dmg('double-shot', 'Double Shot', 'gun', 34, 8, 'Two gunshots at one foe.', { accuracy: 90, hits: [2, 2] }),
  dmg('mapsio', 'Mapsio', 'psy', 58, 14, 'Psychic damage to every foe.', { target: 'allEnemies' }),
  dmg('mafreich', 'Mafreila', 'nuke', 58, 14, 'Nuclear damage to every foe.', { target: 'allEnemies' }),
  // Shadow-flavoured extras
  phys('bash', 'Bash', 52, 5, 'A blunt shadow strike.'),
  phys('sledgehammer', 'Sledgehammer', 66, 8, 'A crushing blow that can leave a target dizzy.', { ailment: 'dizzy', ailmentChance: 0.25 }),
  dmg('snap', 'Snap', 'gun', 58, 0, 'A sharp gunshot from the dark.', { hpCostPct: 4 }),
  dmg('megido', 'Megido', 'almighty', 62, 15, 'Almighty damage to every foe; nothing resists it.', { target: 'allEnemies' }),
  dmg('deathbound', 'Deathbound', 'phys', 72, 14, 'A frenzied physical assault on every foe.', { target: 'allEnemies' }),

  support('counter', 'Counter', 'passive', 0, 'self', 'Sometimes counters physical attacks.', { passive: 'counter' }),
  support('high-counter', 'High Counter', 'passive', 0, 'self', 'Often counters physical attacks hard.', { passive: 'high-counter' }),
  support('apt-pupil', 'Apt Pupil', 'passive', 0, 'self', 'Raises critical rate.', { passive: 'apt-pupil' }),
  support('regenerate-1', 'Regenerate 1', 'passive', 0, 'self', 'Restores a little HP each turn.', { passive: 'regenerate' }),
  support('invigorate-1', 'Invigorate 1', 'passive', 0, 'self', 'Restores a little SP each turn.', { passive: 'invigorate' }),
  support('dodge-fire', 'Dodge Fire', 'passive', 0, 'self', 'Greatly raises evasion against fire.', { passive: 'dodge-fire' }),
  support('dodge-ice', 'Dodge Ice', 'passive', 0, 'self', 'Greatly raises evasion against ice.', { passive: 'dodge-ice' }),
  support('dodge-elec', 'Dodge Elec', 'passive', 0, 'self', 'Greatly raises evasion against electric attacks.', { passive: 'dodge-elec' }),
  support('angelic-grace', 'Angelic Grace', 'passive', 0, 'self', 'Raises evasion against magic.', { passive: 'angelic-grace' }),
  support('resist-fire', 'Resist Fire', 'passive', 0, 'self', 'Reduces fire damage taken.', { passive: 'resist-fire' }),
  support('resist-ice', 'Resist Ice', 'passive', 0, 'self', 'Reduces ice damage taken.', { passive: 'resist-ice' }),
  support('null-psy', 'Null Psy', 'passive', 0, 'self', 'Nullifies psychic damage.', { passive: 'null-psy' }),
  support('arms-master', 'Arms Master', 'passive', 0, 'self', 'Halves HP costs of physical skills.', { passive: 'arms-master' }),
  support('spell-master', 'Spell Master', 'passive', 0, 'self', 'Halves SP costs.', { passive: 'spell-master' }),
].map((s) => [s.id, s]))

export interface UnitDef {
  id: string
  name: string
  persona?: string
  role: string
  hp: number
  sp: number
  stats: Stats
  affinities: Partial<Record<Element, Affinity>>
  skills: string[]
  accent: string
  glyph: string
  personality?: Personality
  tier?: number
  boss?: boolean
  passives?: string[]
  ammo?: number
  gunPower?: number
}

export const PARTY: UnitDef[] = [
  { id: 'joker', name: 'Joker', persona: 'Arsène', role: 'Curse / Physical', hp: 330, sp: 95, stats: { st: 32, ma: 34, en: 28, ag: 34, lu: 30 }, affinities: { curse: 'null', bless: 'weak' }, skills: ['eiha', 'eiga', 'cleave', 'double-fangs', 'dream-needle', 'sukunda'], accent: '#e60012', glyph: 'J' },
  { id: 'skull', name: 'Skull', persona: 'Captain Kidd', role: 'Electric / Physical', hp: 380, sp: 70, stats: { st: 38, ma: 24, en: 32, ag: 26, lu: 22 }, affinities: { elec: 'resist', wind: 'weak' }, skills: ['zio', 'zionga', 'lunge', 'assault-dive', 'charge', 'rampage', 'tarukaja'], accent: '#ffd60a', glyph: 'S' },
  { id: 'panther', name: 'Panther', persona: 'Carmen', role: 'Fire / Ailments', hp: 300, sp: 105, stats: { st: 22, ma: 38, en: 24, ag: 30, lu: 28 }, affinities: { fire: 'resist', ice: 'weak' }, skills: ['agi', 'agilao', 'maragi', 'dormina', 'concentrate', 'tarunda'], accent: '#ff5a3c', glyph: 'P' },
  { id: 'mona', name: 'Mona', persona: 'Mercurius', role: 'Wind / Healing', hp: 285, sp: 110, stats: { st: 24, ma: 32, en: 24, ag: 38, lu: 30 }, affinities: { wind: 'resist', elec: 'weak' }, skills: ['garu', 'garula', 'magaru', 'dia', 'media', 'concentrate', 'patra'], accent: '#35c4ff', glyph: 'M' },
  { id: 'fox', name: 'Fox', persona: 'Goemon', role: 'Ice / Physical', hp: 340, sp: 75, stats: { st: 36, ma: 26, en: 28, ag: 32, lu: 24 }, affinities: { ice: 'resist', fire: 'weak' }, skills: ['bufu', 'bufula', 'mabufu', 'vicious-strike', 'tempest-slash', 'charge', 'sukukaja'], accent: '#9be7ff', glyph: 'F' },
  { id: 'queen', name: 'Queen', persona: 'Johanna', role: 'Nuclear / Healing', hp: 350, sp: 100, stats: { st: 30, ma: 34, en: 30, ag: 28, lu: 26 }, affinities: { nuke: 'resist', psy: 'weak' }, skills: ['frei', 'freila', 'mafrei', 'diarama', 'mediarama', 'concentrate', 'rakukaja'], accent: '#3157ff', glyph: 'Q' },
  { id: 'noir', name: 'Noir', persona: 'Milady', role: 'Psychic / Gun', hp: 320, sp: 90, stats: { st: 30, ma: 32, en: 28, ag: 26, lu: 32 }, affinities: { psy: 'resist', nuke: 'weak' }, skills: ['psi', 'psio', 'mapsi', 'triple-down', 'one-shot-kill', 'rakunda'], accent: '#c77dff', glyph: 'N' },
  { id: 'crow', name: 'Crow', persona: 'Robin Hood', role: 'Bless / Curse', hp: 330, sp: 100, stats: { st: 30, ma: 36, en: 26, ag: 32, lu: 26 }, affinities: { bless: 'resist', curse: 'weak' }, skills: ['kouha', 'kouga', 'makouha', 'eiha', 'kill-rush', 'concentrate', 'rakunda'], accent: '#f2f2f2', glyph: 'C' },
]

const PARTY_TRAITS: Record<string, { passives: string[]; ammo: number; gunPower: number; extraSkills: string[] }> = {
  joker: { passives: ['apt-pupil'], ammo: 8, gunPower: 54, extraSkills: [] },
  skull: { passives: ['counter', 'regenerate-1'], ammo: 6, gunPower: 58, extraSkills: [] },
  panther: { passives: ['dodge-fire'], ammo: 10, gunPower: 50, extraSkills: ['pulina'] },
  mona: { passives: ['invigorate-1', 'dodge-elec'], ammo: 6, gunPower: 46, extraSkills: ['dekunda'] },
  fox: { passives: ['high-counter', 'dodge-ice'], ammo: 8, gunPower: 52, extraSkills: [] },
  queen: { passives: ['resist-fire'], ammo: 8, gunPower: 56, extraSkills: ['makarakarn', 'dekaja'] },
  noir: { passives: ['null-psy'], ammo: 12, gunPower: 62, extraSkills: ['tetrakarn', 'double-shot'] },
  crow: { passives: ['angelic-grace'], ammo: 8, gunPower: 54, extraSkills: ['hama', 'mudo'] },
}
for (const member of PARTY) {
  const traits = PARTY_TRAITS[member.id]
  if (traits) { member.passives = traits.passives; member.ammo = traits.ammo; member.gunPower = traits.gunPower; member.skills = [...member.skills, ...traits.extraSkills] }
}

export const SHADOWS: UnitDef[] = [
  { id: 'slime', name: 'Slime', role: 'Soft Magician ooze', hp: 180, sp: 55, stats: { st: 22, ma: 18, en: 22, ag: 20, lu: 18 }, affinities: { fire: 'weak', wind: 'weak' }, skills: ['lunge', 'eiha', 'sukunda'], accent: '#8bc34a', glyph: '●' },
  { id: 'jack-frost', name: 'Jack Frost', role: 'Cheerful Magician snow sprite', hp: 240, sp: 80, stats: { st: 20, ma: 34, en: 24, ag: 30, lu: 30 }, affinities: { ice: 'drain', fire: 'weak' }, skills: ['bufu', 'bufula', 'mabufu', 'concentrate'], accent: '#8be9fd', glyph: '☃' },
  { id: 'mothman', name: 'Mothman', role: 'Moon omen', hp: 280, sp: 70, stats: { st: 28, ma: 30, en: 26, ag: 34, lu: 28 }, affinities: { elec: 'null', gun: 'weak' }, skills: ['zio', 'zionga', 'mazio', 'sukunda'], accent: '#7e57c2', glyph: '☽' },
  { id: 'diego', name: 'Diego', role: 'Emperor ice blade', hp: 230, sp: 85, stats: { st: 24, ma: 34, en: 26, ag: 30, lu: 28 }, affinities: { ice: 'resist', fire: 'weak' }, skills: ['bufu', 'bufula', 'dia'], accent: '#9be7ff', glyph: '❄' },
  { id: 'black-frost', name: 'Black Frost', role: 'Foolish ice tyrant', hp: 330, sp: 80, stats: { st: 34, ma: 32, en: 30, ag: 26, lu: 24 }, affinities: { ice: 'drain', fire: 'resist', bless: 'weak' }, skills: ['bufula', 'mabufu', 'eiha', 'tarukaja'], accent: '#37474f', glyph: '♚' },
  { id: 'lucy', name: 'Lucy', role: 'Lovers inferno', hp: 250, sp: 90, stats: { st: 22, ma: 38, en: 24, ag: 30, lu: 30 }, affinities: { fire: 'drain', ice: 'weak', wind: 'weak' }, skills: ['agi', 'agilao', 'maragi', 'rakunda'], accent: '#ff5a3c', glyph: '♥' },
  { id: 'cendrillon', name: 'Cendrillon', role: 'Faith glass dancer', hp: 320, sp: 95, stats: { st: 30, ma: 36, en: 28, ag: 34, lu: 32 }, affinities: { bless: 'null', curse: 'weak', elec: 'weak' }, skills: ['kouha', 'kouga', 'cleave', 'dia'], accent: '#ffe082', glyph: '✦' },
  { id: 'quetzalcoatl', name: 'Quetzalcoatl', role: 'Sun serpent', hp: 360, sp: 75, stats: { st: 36, ma: 32, en: 32, ag: 30, lu: 26 }, affinities: { wind: 'null', ice: 'weak', fire: 'resist' }, skills: ['garula', 'magaru', 'assault-dive', 'rakunda'], accent: '#26a69a', glyph: '☀' },
  { id: 'gorokichi', name: 'Gorokichi', role: 'Chariot thunder punk', hp: 380, sp: 70, stats: { st: 38, ma: 28, en: 34, ag: 30, lu: 24 }, affinities: { elec: 'drain', wind: 'weak' }, skills: ['zionga', 'mazio', 'bash', 'tarukaja'], accent: '#ffd60a', glyph: '⚡' },
  { id: 'loki', name: 'Loki', role: 'Fool in black armour', hp: 340, sp: 100, stats: { st: 32, ma: 40, en: 28, ag: 34, lu: 28 }, affinities: { curse: 'resist', bless: 'repel', fire: 'weak' }, skills: ['eiga', 'eiha', 'cleave', 'concentrate'], accent: '#c62828', glyph: '♠' },
  { id: 'necronomicon', name: 'Necronomicon', role: 'Hermit navigation cube', hp: 280, sp: 110, stats: { st: 20, ma: 36, en: 28, ag: 32, lu: 36 }, affinities: { psy: 'resist', wind: 'weak' }, skills: ['psi', 'psio', 'sukukaja', 'dia'], accent: '#69f0ae', glyph: '▣' },
  { id: 'ella', name: 'Ella', role: 'Empress musketeer', hp: 300, sp: 95, stats: { st: 28, ma: 34, en: 28, ag: 28, lu: 32 }, affinities: { psy: 'resist', nuke: 'weak' }, skills: ['psio', 'mapsi', 'rakunda', 'dia'], accent: '#c77dff', glyph: '✿' },
  { id: 'celestine', name: 'Celestine', role: 'Priestess reactor', hp: 310, sp: 115, stats: { st: 24, ma: 40, en: 30, ag: 32, lu: 32 }, affinities: { nuke: 'resist', psy: 'weak', gun: 'weak' }, skills: ['freila', 'mafrei', 'media', 'concentrate'], accent: '#3157ff', glyph: '⚛' },
  { id: 'pandora', name: 'Pandora', role: 'Hope in a box', hp: 300, sp: 105, stats: { st: 26, ma: 36, en: 28, ag: 34, lu: 30 }, affinities: { wind: 'resist', curse: 'weak' }, skills: ['garula', 'magaru', 'media', 'sukukaja'], accent: '#80deea', glyph: '✧' },
  { id: 'valjean', name: 'Valjean', role: 'Apostle of the lawless', hp: 400, sp: 60, stats: { st: 42, ma: 22, en: 36, ag: 32, lu: 26 }, affinities: { phys: 'resist', bless: 'weak', wind: 'weak' }, skills: ['vicious-strike', 'sledgehammer', 'tarukaja'], accent: '#00838f', glyph: '⚔' },
  { id: 'fafnir', name: 'Fafnir', role: 'Hermit dragon', hp: 430, sp: 80, stats: { st: 38, ma: 32, en: 40, ag: 24, lu: 24 }, affinities: { nuke: 'drain', ice: 'weak', phys: 'resist' }, skills: ['freila', 'assault-dive', 'tarukaja', 'charge'], accent: '#bf360c', glyph: '▲' },
  { id: 'hereward', name: 'Hereward', role: 'Faith black mask', hp: 450, sp: 90, stats: { st: 40, ma: 34, en: 36, ag: 32, lu: 28 }, affinities: { bless: 'resist', curse: 'weak', psy: 'weak' }, skills: ['kouga', 'kill-rush', 'charge', 'tarukaja'], accent: '#f2f2f2', glyph: '♛' },
  { id: 'lucifer', name: 'Lucifer', role: 'Judgement morning star', hp: 480, sp: 120, stats: { st: 36, ma: 44, en: 36, ag: 30, lu: 32 }, affinities: { bless: 'drain', ice: 'weak', elec: 'weak' }, skills: ['eigaon', 'megido', 'concentrate', 'tarunda'], accent: '#e8eaf6', glyph: '★' },
  { id: 'satanael', name: 'Satanael', role: 'Boss — rebellious angel', hp: 1350, sp: 999, stats: { st: 34, ma: 46, en: 38, ag: 36, lu: 38 }, affinities: { curse: 'drain', bless: 'weak', phys: 'resist' }, skills: ['eigaon', 'eiha', 'dormina', 'concentrate', 'megidolaon', 'tarunda'], accent: '#e60012', glyph: '♕', personality: 'irritable', tier: 8, boss: true },
  { id: 'satan', name: 'Satan', role: 'Boss — shifting weakness', hp: 1500, sp: 999, stats: { st: 42, ma: 42, en: 40, ag: 34, lu: 34 }, affinities: { ice: 'drain', bless: 'weak', phys: 'resist', gun: 'resist' }, skills: ['megido', 'deathbound', 'bufula', 'kouga', 'tarunda', 'rakunda'], accent: '#111111', glyph: '☠', personality: 'gloomy', tier: 8, boss: true },
]

const SHADOW_TRAITS: Record<string, { personality: Personality; tier: number }> = {
  slime: { personality: 'timid', tier: 1 }, 'jack-frost': { personality: 'upbeat', tier: 1 },
  mothman: { personality: 'irritable', tier: 1 }, diego: { personality: 'gloomy', tier: 1 },
  'black-frost': { personality: 'irritable', tier: 2 }, lucy: { personality: 'upbeat', tier: 2 },
  cendrillon: { personality: 'gloomy', tier: 3 }, quetzalcoatl: { personality: 'gloomy', tier: 3 },
  gorokichi: { personality: 'irritable', tier: 3 }, loki: { personality: 'irritable', tier: 3 },
  necronomicon: { personality: 'upbeat', tier: 3 }, ella: { personality: 'upbeat', tier: 3 },
  celestine: { personality: 'gloomy', tier: 3 }, pandora: { personality: 'timid', tier: 3 },
  valjean: { personality: 'irritable', tier: 4 }, fafnir: { personality: 'gloomy', tier: 4 },
  hereward: { personality: 'irritable', tier: 4 }, lucifer: { personality: 'gloomy', tier: 4 },
}
for (const shadow of SHADOWS) Object.assign(shadow, SHADOW_TRAITS[shadow.id] ?? {})

const SHADOW_EXTRA: Record<string, { passives?: string[]; extraSkills?: string[] }> = {
  slime: { passives: ['dodge-elec'] }, diego: { passives: ['resist-ice'] },
  cendrillon: { extraSkills: ['hama'] }, lucy: { extraSkills: ['brain-jack', 'evil-touch'] },
  'jack-frost': { passives: ['dodge-fire'] }, celestine: { passives: ['angelic-grace'], extraSkills: ['tetrakarn'] },
  fafnir: { extraSkills: ['makarakarn'] }, valjean: { passives: ['counter'] },
  satanael: { extraSkills: ['mudoon', 'ghastly-wail'] }, satan: { extraSkills: ['mamudo', 'mahama', 'megidola'] },
  gorokichi: { extraSkills: ['taunt'] }, necronomicon: { passives: ['apt-pupil'] },
}
for (const shadow of SHADOWS) {
  const extra = SHADOW_EXTRA[shadow.id]
  if (extra) { shadow.passives = extra.passives ?? []; shadow.skills = [...shadow.skills, ...(extra.extraSkills ?? [])] }
}

export const PERSONALITY_LABEL: Record<Personality, string> = {
  timid: 'Timid — folds easily, especially for yen',
  gloomy: 'Gloomy — responds better to items and recruiting',
  upbeat: 'Upbeat — cheerful and comparatively generous',
  irritable: 'Irritable — likely to refuse and lash out',
}

export const PARTY_BY_ID = Object.fromEntries(PARTY.map((u) => [u.id, u]))
export const SHADOW_BY_ID = Object.fromEntries(SHADOWS.map((u) => [u.id, u]))

export type EquipSlot = 'melee' | 'gun' | 'armour' | 'accessory'
export type ItemCategory = 'consumable' | EquipSlot | 'ammo'

export interface ItemDef {
  id: string
  name: string
  blurb: string
  stock: number
  price: number
  category: ItemCategory
  stackLimit: number
  slot?: EquipSlot
  stats?: Partial<Stats>
  hp?: number
  sp?: number
  passives?: string[]
  ammo?: number
  gunPower?: number
  healHp?: number
  healSp?: number
  fullHeal?: boolean
  revive?: boolean
  cure?: boolean
  reload?: number
  unlockWave?: number
  sell?: number
}

const consumable = (id: string, name: string, blurb: string, stock: number, price: number, extra: Partial<ItemDef> = {}): ItemDef => ({
  id, name, blurb, stock, price, category: 'consumable', stackLimit: 12, sell: Math.round(price * 0.4), ...extra,
})
const gear = (id: string, name: string, slot: EquipSlot, blurb: string, price: number, extra: Partial<ItemDef> = {}): ItemDef => ({
  id, name, blurb, stock: 0, price, category: slot, slot, stackLimit: 1, sell: Math.round(price * 0.5), ...extra,
})

export const ITEMS: ItemDef[] = [
  consumable('medicine', 'Medicine', 'Restores 120 HP to an ally.', 3, 700, { healHp: 120 }),
  consumable('snuff-soul', 'Snuff Soul', 'Restores 50 SP to an ally.', 2, 1200, { healSp: 50 }),
  consumable('revival-bead', 'Revival Bead', 'Revives a fallen ally at half HP.', 1, 3000, { revive: true }),
  consumable('amrita-soda', 'Amrita Soda', 'Clears a status ailment from an ally.', 1, 800, { cure: true }),
  consumable('life-ointment', 'Life Ointment', 'Fully restores HP to an ally.', 0, 1800, { fullHeal: true }),
  consumable('soul-food', 'Soul Food', 'Restores 100 SP to an ally.', 0, 2400, { healSp: 100 }),
  { id: 'ammo-clip', name: 'Ammo Clip', blurb: 'Reloads 6 gun rounds for one ally.', stock: 1, price: 400, category: 'ammo', stackLimit: 20, reload: 6, sell: 160 },
  gear('rebel-knife', 'Rebel Knife', 'melee', 'A light blade. +4 Strength.', 1800, { stats: { st: 4 }, unlockWave: 1 }),
  gear('heavy-pipe', 'Heavy Pipe', 'melee', 'A crude pipe. +8 Strength, −2 Agility.', 3200, { stats: { st: 8, ag: -2 }, unlockWave: 2 }),
  gear('starter-pistol', 'Starter Pistol', 'gun', 'A compact pistol. +6 gun power, +2 ammo.', 2200, { gunPower: 6, ammo: 2 }),
  gear('riot-handgun', 'Riot Handgun', 'gun', 'A heavier frame. +14 gun power, +4 ammo.', 4800, { gunPower: 14, ammo: 4, unlockWave: 3 }),
  gear('school-blazer', 'School Blazer', 'armour', 'Padded lining. +40 HP, +2 Endurance.', 2400, { hp: 40, stats: { en: 2 } }),
  gear('metaverse-coat', 'Metaverse Coat', 'armour', 'Heavy coat. +90 HP, Resist Phys.', 5600, { hp: 90, stats: { en: 4 }, passives: ['counter'], unlockWave: 3 }),
  gear('lucky-charm', 'Lucky Charm', 'accessory', 'A cheap charm. +4 Luck.', 1600, { stats: { lu: 4 } }),
  gear('spell-ring', 'Spell Ring', 'accessory', 'A ring that eases spells. Spell Master.', 4200, { passives: ['spell-master'], stats: { ma: 3 }, unlockWave: 2 }),
]

export const ITEM_BY_ID = Object.fromEntries(ITEMS.map((item) => [item.id, item]))
export const CONSUMABLES = ITEMS.filter((item) => item.category === 'consumable' || item.category === 'ammo')
export const EQUIPMENT = ITEMS.filter((item) => item.slot)

/** Data-only example bosses. Not part of the licensed-art Shadow roster. */
export const EXAMPLE_BOSSES: UnitDef[] = [
  {
    id: 'gilded-automaton', name: 'Gilded Automaton', role: 'Boss — scrapwork tyrant',
    hp: 980, sp: 220, stats: { st: 40, ma: 22, en: 38, ag: 24, lu: 20 },
    affinities: { phys: 'resist', gun: 'weak', elec: 'weak' },
    skills: ['bash', 'sledgehammer', 'deathbound', 'charge', 'tarukaja'],
    accent: '#c9a227', glyph: '⚙', personality: 'irritable', tier: 6, boss: true, passives: ['counter'],
  },
  {
    id: 'pale-oracle', name: 'Pale Oracle', role: 'Boss — shifting veil',
    hp: 1100, sp: 340, stats: { st: 24, ma: 42, en: 30, ag: 32, lu: 36 },
    affinities: { bless: 'resist', curse: 'resist', nuke: 'weak' },
    skills: ['kouha', 'eiha', 'megidola', 'concentrate', 'makarakarn', 'sukunda'],
    accent: '#d1c4e9', glyph: '◇', personality: 'gloomy', tier: 6, boss: true, passives: ['angelic-grace'],
  },
]
export const EXAMPLE_BOSS_BY_ID = Object.fromEntries(EXAMPLE_BOSSES.map((u) => [u.id, u]))
export const UNIT_BY_ID: Record<string, UnitDef> = { ...SHADOW_BY_ID, ...EXAMPLE_BOSS_BY_ID }

export const AILMENT_ELEMENT: Record<Ailment, Element> = { burn: 'fire', shock: 'elec', freeze: 'ice', dizzy: 'psy', sleep: 'psy', confuse: 'psy', fear: 'curse', despair: 'curse', rage: 'phys', brainwash: 'psy' }
export const TECHNICAL_AGAINST: Record<Ailment, Element[]> = {
  burn: ['wind', 'nuke'],
  shock: ['phys', 'gun'],
  freeze: ['phys', 'gun'],
  dizzy: ['psy'],
  sleep: ['psy'],
  confuse: ['psy'],
  fear: ['psy'],
  despair: ['psy'],
  rage: ['psy'],
  brainwash: ['psy'],
}
export const AILMENT_LABEL: Record<Ailment, string> = {
  burn: 'Burn', shock: 'Shock', freeze: 'Freeze', dizzy: 'Dizzy', sleep: 'Sleep',
  confuse: 'Confuse', fear: 'Fear', despair: 'Despair', rage: 'Rage', brainwash: 'Brainwash',
}

// Joker's Wild Card stock. Stats/affinities/skills swap with the active Persona;
// Joker's HP/SP pools stay his own (documented simplification).
export interface PersonaDef {
  id: string; name: string; role: string; stats: Stats
  affinities: Partial<Record<Element, Affinity>>; skills: string[]; passives: string[]
  accent: string; glyph: string
}
export const JOKER_PERSONAS: PersonaDef[] = [
  { id: 'arsene', name: 'Arsène', role: 'Curse / Physical', stats: { st: 32, ma: 34, en: 28, ag: 34, lu: 30 }, affinities: { curse: 'null', bless: 'weak' }, skills: ['eiha', 'eiga', 'cleave', 'double-fangs', 'dream-needle', 'sukunda'], passives: ['apt-pupil'], accent: '#e60012', glyph: '♠' },
  { id: 'slime', name: 'Slime', role: 'Physical / Curse', stats: { st: 24, ma: 22, en: 28, ag: 22, lu: 20 }, affinities: { fire: 'weak', wind: 'weak' }, skills: ['lunge', 'eiha', 'sukunda', 'bash'], passives: ['regenerate-1'], accent: '#8bc34a', glyph: '●' },
  { id: 'jack-frost', name: 'Jack Frost', role: 'Ice', stats: { st: 20, ma: 40, en: 28, ag: 32, lu: 30 }, affinities: { ice: 'drain', fire: 'weak' }, skills: ['bufu', 'bufula', 'mabufu', 'concentrate', 'dia'], passives: ['dodge-fire'], accent: '#8be9fd', glyph: '☃' },
  { id: 'mothman', name: 'Mothman', role: 'Electric', stats: { st: 26, ma: 36, en: 26, ag: 38, lu: 32 }, affinities: { elec: 'resist', gun: 'weak' }, skills: ['zio', 'zionga', 'mazio', 'sukunda', 'sukukaja'], passives: ['dodge-elec', 'invigorate-1'], accent: '#7e57c2', glyph: '☽' },
  { id: 'black-frost', name: 'Black Frost', role: 'Ice / Curse', stats: { st: 36, ma: 36, en: 34, ag: 28, lu: 26 }, affinities: { ice: 'drain', fire: 'resist', bless: 'weak' }, skills: ['bufula', 'mabufu', 'eiha', 'charge', 'tarukaja'], passives: ['counter', 'arms-master'], accent: '#37474f', glyph: '♚' },
  { id: 'loki', name: 'Loki', role: 'Curse / Bless', stats: { st: 34, ma: 42, en: 30, ag: 34, lu: 30 }, affinities: { curse: 'resist', bless: 'repel', fire: 'weak' }, skills: ['eiha', 'eiga', 'cleave', 'concentrate', 'sukunda'], passives: ['apt-pupil'], accent: '#c62828', glyph: '♠' },
]
export const PERSONA_BY_ID = Object.fromEntries(JOKER_PERSONAS.map((p) => [p.id, p]))
