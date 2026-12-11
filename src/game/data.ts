export type Element = 'phys' | 'gun' | 'fire' | 'ice' | 'elec' | 'wind' | 'psy' | 'nuke' | 'bless' | 'curse' | 'almighty'
export type Affinity = 'weak' | 'resist' | 'null' | 'drain' | 'repel'
export type Ailment = 'burn' | 'shock' | 'freeze' | 'dizzy'
export type BuffStat = 'atk' | 'def' | 'agi'
export type TargetKind = 'enemy' | 'allEnemies' | 'ally' | 'allAllies' | 'self'
export type Personality = 'timid' | 'gloomy' | 'upbeat' | 'irritable'
export type ChargeKind = 'phys' | 'magic'

export const ELEMENT_LABEL: Record<Element, string> = {
  phys: 'Physical', gun: 'Gun', fire: 'Fire', ice: 'Ice', elec: 'Electric', wind: 'Wind',
  psy: 'Psychic', nuke: 'Nuclear', bless: 'Bless', curse: 'Curse', almighty: 'Almighty',
}

export interface Stats { st: number; ma: number; en: number; ag: number; lu: number }

export interface Skill {
  id: string
  name: string
  kind: 'damage' | 'heal' | 'buff' | 'debuff' | 'status' | 'revive' | 'charge'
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
  support('dormina', 'Dormina', 'status', 5, 'enemy', 'A drowsy hex that can leave a foe dizzy.', { ailment: 'dizzy', ailmentChance: 0.65, accuracy: 88 }),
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
  // Shadow-flavoured extras
  phys('bash', 'Bash', 52, 5, 'A blunt shadow strike.'),
  phys('sledgehammer', 'Sledgehammer', 66, 8, 'A crushing blow that can leave a target dizzy.', { ailment: 'dizzy', ailmentChance: 0.25 }),
  dmg('snap', 'Snap', 'gun', 58, 0, 'A sharp gunshot from the dark.', { hpCostPct: 4 }),
  dmg('megido', 'Megido', 'almighty', 62, 15, 'Almighty damage to every foe; nothing resists it.', { target: 'allEnemies' }),
  dmg('deathbound', 'Deathbound', 'phys', 72, 14, 'A frenzied physical assault on every foe.', { target: 'allEnemies' }),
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
}

export const PARTY: UnitDef[] = [
  { id: 'joker', name: 'Joker', persona: 'Arsène', role: 'Curse / Physical', hp: 330, sp: 95, stats: { st: 32, ma: 34, en: 28, ag: 34, lu: 30 }, affinities: { curse: 'null', bless: 'weak' }, skills: ['eiha', 'eiga', 'cleave', 'double-fangs', 'dream-needle', 'sukunda'], accent: '#e60012', glyph: 'J' },
  { id: 'skull', name: 'Skull', persona: 'Captain Kidd', role: 'Electric / Physical', hp: 380, sp: 70, stats: { st: 38, ma: 24, en: 32, ag: 26, lu: 22 }, affinities: { elec: 'resist', wind: 'weak' }, skills: ['zio', 'zionga', 'lunge', 'assault-dive', 'charge', 'rampage', 'tarukaja'], accent: '#ffd60a', glyph: 'S' },
  { id: 'panther', name: 'Panther', persona: 'Carmen', role: 'Fire / Ailments', hp: 300, sp: 105, stats: { st: 22, ma: 38, en: 24, ag: 30, lu: 28 }, affinities: { fire: 'resist', ice: 'weak' }, skills: ['agi', 'agilao', 'maragi', 'dormina', 'concentrate', 'tarunda'], accent: '#ff5a3c', glyph: 'P' },
  { id: 'mona', name: 'Mona', persona: 'Zorro', role: 'Wind / Healing', hp: 285, sp: 110, stats: { st: 24, ma: 32, en: 24, ag: 38, lu: 30 }, affinities: { wind: 'resist', elec: 'weak' }, skills: ['garu', 'garula', 'magaru', 'dia', 'media', 'concentrate', 'patra'], accent: '#35c4ff', glyph: 'M' },
  { id: 'fox', name: 'Fox', persona: 'Goemon', role: 'Ice / Physical', hp: 340, sp: 75, stats: { st: 36, ma: 26, en: 28, ag: 32, lu: 24 }, affinities: { ice: 'resist', fire: 'weak' }, skills: ['bufu', 'bufula', 'mabufu', 'vicious-strike', 'tempest-slash', 'charge', 'sukukaja'], accent: '#9be7ff', glyph: 'F' },
  { id: 'queen', name: 'Queen', persona: 'Johanna', role: 'Nuclear / Healing', hp: 350, sp: 100, stats: { st: 30, ma: 34, en: 30, ag: 28, lu: 26 }, affinities: { nuke: 'resist', psy: 'weak' }, skills: ['frei', 'freila', 'mafrei', 'diarama', 'mediarama', 'concentrate', 'rakukaja'], accent: '#3157ff', glyph: 'Q' },
  { id: 'noir', name: 'Noir', persona: 'Milady', role: 'Psychic / Gun', hp: 320, sp: 90, stats: { st: 30, ma: 32, en: 28, ag: 26, lu: 32 }, affinities: { psy: 'resist', nuke: 'weak' }, skills: ['psi', 'psio', 'mapsi', 'triple-down', 'one-shot-kill', 'rakunda'], accent: '#c77dff', glyph: 'N' },
  { id: 'crow', name: 'Crow', persona: 'Robin Hood', role: 'Bless / Curse', hp: 330, sp: 100, stats: { st: 30, ma: 36, en: 26, ag: 32, lu: 26 }, affinities: { bless: 'resist', curse: 'weak' }, skills: ['kouha', 'kouga', 'makouha', 'eiha', 'kill-rush', 'concentrate', 'rakunda'], accent: '#f2f2f2', glyph: 'C' },
]

export const SHADOWS: UnitDef[] = [
  { id: 'pixie', name: 'Pixie', role: 'Fickle trickster', hp: 170, sp: 70, stats: { st: 16, ma: 28, en: 18, ag: 34, lu: 26 }, affinities: { elec: 'weak', gun: 'weak', bless: 'resist', curse: 'weak' }, skills: ['zio', 'dia', 'patra'], accent: '#7ee787', glyph: '✦' },
  { id: 'jack-o-lantern', name: "Jack-o'-Lantern", role: 'Grinning ember', hp: 210, sp: 65, stats: { st: 20, ma: 30, en: 22, ag: 24, lu: 24 }, affinities: { fire: 'drain', ice: 'weak', wind: 'weak' }, skills: ['agi', 'maragi', 'rakunda'], accent: '#ff8c1a', glyph: '◆' },
  { id: 'bicorn', name: 'Bicorn', role: 'Two-horned brute', hp: 300, sp: 45, stats: { st: 34, ma: 18, en: 30, ag: 22, lu: 18 }, affinities: { elec: 'weak', curse: 'resist' }, skills: ['lunge', 'bash', 'tarukaja'], accent: '#8d6e63', glyph: '♞' },
  { id: 'silky', name: 'Silky', role: 'Cold housekeeper', hp: 230, sp: 85, stats: { st: 18, ma: 34, en: 24, ag: 28, lu: 28 }, affinities: { ice: 'resist', fire: 'weak', elec: 'weak' }, skills: ['bufu', 'bufula', 'dia'], accent: '#bfe9ff', glyph: '❄' },
  { id: 'berith', name: 'Berith', role: 'Mounted duke', hp: 330, sp: 60, stats: { st: 36, ma: 26, en: 32, ag: 24, lu: 22 }, affinities: { fire: 'resist', ice: 'weak' }, skills: ['cleave', 'agi', 'tarukaja'], accent: '#c62828', glyph: '♜' },
  { id: 'eligor', name: 'Eligor', role: 'Crimson lancer', hp: 360, sp: 65, stats: { st: 38, ma: 28, en: 34, ag: 26, lu: 24 }, affinities: { fire: 'resist', elec: 'weak' }, skills: ['assault-dive', 'maragi', 'rakunda'], accent: '#ad1457', glyph: '♝' },
  { id: 'archangel', name: 'Archangel', role: 'Stern judge', hp: 320, sp: 90, stats: { st: 32, ma: 36, en: 30, ag: 28, lu: 30 }, affinities: { bless: 'null', curse: 'weak', elec: 'weak' }, skills: ['kouha', 'kouga', 'cleave', 'dia'], accent: '#ffe082', glyph: '✚' },
  { id: 'nue', name: 'Nue', role: 'Storm chimera', hp: 380, sp: 80, stats: { st: 34, ma: 32, en: 32, ag: 30, lu: 20 }, affinities: { elec: 'drain', fire: 'weak' }, skills: ['zionga', 'mazio', 'bash'], accent: '#5e35b1', glyph: '☰' },
  { id: 'rakshasa', name: 'Rakshasa', role: 'Twin-blade demon', hp: 390, sp: 55, stats: { st: 42, ma: 20, en: 34, ag: 34, lu: 26 }, affinities: { phys: 'resist', bless: 'weak', wind: 'weak' }, skills: ['vicious-strike', 'sledgehammer', 'tarukaja'], accent: '#00838f', glyph: '⚔' },
  { id: 'succubus', name: 'Succubus', role: 'Velvet temptress', hp: 300, sp: 110, stats: { st: 22, ma: 40, en: 26, ag: 32, lu: 34 }, affinities: { fire: 'resist', bless: 'weak', ice: 'weak' }, skills: ['agilao', 'dormina', 'eiha', 'tarunda'], accent: '#ec407a', glyph: '♥' },
  { id: 'jack-frost', name: 'Jack Frost', role: 'Cheerful snow sprite', hp: 240, sp: 80, stats: { st: 20, ma: 34, en: 24, ag: 30, lu: 30 }, affinities: { ice: 'drain', fire: 'weak' }, skills: ['bufu', 'bufula', 'mabufu', 'concentrate'], accent: '#8be9fd', glyph: '☃', personality: 'upbeat', tier: 2 },
  { id: 'pyro-jack', name: 'Pyro Jack', role: 'Lantern trickster', hp: 250, sp: 85, stats: { st: 22, ma: 36, en: 24, ag: 28, lu: 28 }, affinities: { fire: 'drain', ice: 'weak', wind: 'weak' }, skills: ['agilao', 'maragi', 'dormina', 'concentrate'], accent: '#ff7043', glyph: '♨', personality: 'upbeat', tier: 2 },
  { id: 'kelpie', name: 'Kelpie', role: 'River horse', hp: 300, sp: 70, stats: { st: 30, ma: 28, en: 28, ag: 34, lu: 22 }, affinities: { ice: 'resist', elec: 'weak' }, skills: ['garula', 'bufu', 'lunge', 'sukukaja'], accent: '#26a69a', glyph: '♘', personality: 'timid', tier: 2 },
  { id: 'obariyon', name: 'Obariyon', role: 'Piggyback nuisance', hp: 260, sp: 55, stats: { st: 32, ma: 20, en: 26, ag: 36, lu: 30 }, affinities: { phys: 'resist', elec: 'weak' }, skills: ['double-fangs', 'bash', 'sukunda'], accent: '#a1887f', glyph: '♟', personality: 'irritable', tier: 2 },
  { id: 'cait-sith', name: 'Cait Sith', role: 'Booted fortune cat', hp: 280, sp: 90, stats: { st: 28, ma: 32, en: 26, ag: 38, lu: 38 }, affinities: { elec: 'resist', wind: 'weak' }, skills: ['zionga', 'mazio', 'dia', 'sukukaja'], accent: '#fdd835', glyph: '♞', personality: 'upbeat', tier: 3 },
  { id: 'high-pixie', name: 'High Pixie', role: 'Regal wind fairy', hp: 300, sp: 115, stats: { st: 22, ma: 40, en: 28, ag: 40, lu: 34 }, affinities: { wind: 'resist', gun: 'weak', curse: 'weak' }, skills: ['garula', 'magaru', 'media', 'concentrate'], accent: '#69f0ae', glyph: '✿', personality: 'gloomy', tier: 3 },
  { id: 'shiki-ouji', name: 'Shiki-Ouji', role: 'Paper guardian', hp: 420, sp: 75, stats: { st: 36, ma: 30, en: 38, ag: 24, lu: 24 }, affinities: { phys: 'null', gun: 'null', nuke: 'weak' }, skills: ['assault-dive', 'tarukaja', 'rakukaja', 'charge'], accent: '#d7ccc8', glyph: '▣', personality: 'gloomy', tier: 4 },
  { id: 'kin-ki', name: 'Kin-Ki', role: 'Golden ogre', hp: 460, sp: 65, stats: { st: 44, ma: 24, en: 40, ag: 26, lu: 22 }, affinities: { phys: 'resist', psy: 'weak' }, skills: ['rampage', 'swift-strike', 'charge', 'tarukaja'], accent: '#ffb300', glyph: '♛', personality: 'irritable', tier: 4 },
  { id: 'alice', name: 'Alice', role: 'Boss — tea-party tyrant', hp: 1350, sp: 999, stats: { st: 34, ma: 46, en: 38, ag: 36, lu: 38 }, affinities: { curse: 'repel', bless: 'weak', phys: 'resist' }, skills: ['die-for-me', 'eigaon', 'dormina', 'concentrate', 'megidolaon', 'tarunda'], accent: '#7e57c2', glyph: '♕', personality: 'irritable', tier: 8, boss: true },
  { id: 'reaper', name: 'The Reaper', role: 'Boss — shifting weakness', hp: 1500, sp: 999, stats: { st: 42, ma: 42, en: 40, ag: 34, lu: 34 }, affinities: { phys: 'resist', gun: 'resist', bless: 'null', curse: 'null' }, skills: ['megido', 'deathbound', 'eiga', 'kouga', 'tarunda', 'rakunda'], accent: '#111111', glyph: '☠', personality: 'gloomy', tier: 8, boss: true },
]

const SHADOW_TRAITS: Record<string, { personality: Personality; tier: number }> = {
  pixie: { personality: 'upbeat', tier: 1 }, 'jack-o-lantern': { personality: 'upbeat', tier: 1 },
  bicorn: { personality: 'irritable', tier: 1 }, silky: { personality: 'gloomy', tier: 1 },
  berith: { personality: 'irritable', tier: 2 }, eligor: { personality: 'gloomy', tier: 3 },
  archangel: { personality: 'gloomy', tier: 3 }, nue: { personality: 'irritable', tier: 3 },
  rakshasa: { personality: 'irritable', tier: 4 }, succubus: { personality: 'upbeat', tier: 3 },
}
for (const shadow of SHADOWS) Object.assign(shadow, SHADOW_TRAITS[shadow.id] ?? {})

export const PERSONALITY_LABEL: Record<Personality, string> = {
  timid: 'Timid — folds easily, especially for yen',
  gloomy: 'Gloomy — responds better to items and recruiting',
  upbeat: 'Upbeat — cheerful and comparatively generous',
  irritable: 'Irritable — likely to refuse and lash out',
}

export const PARTY_BY_ID = Object.fromEntries(PARTY.map((u) => [u.id, u]))
export const SHADOW_BY_ID = Object.fromEntries(SHADOWS.map((u) => [u.id, u]))

export interface ItemDef { id: string; name: string; blurb: string; stock: number; price: number }
export const ITEMS: ItemDef[] = [
  { id: 'medicine', name: 'Medicine', blurb: 'Restores 120 HP to an ally.', stock: 3, price: 700 },
  { id: 'snuff-soul', name: 'Snuff Soul', blurb: 'Restores 50 SP to an ally.', stock: 2, price: 1200 },
  { id: 'revival-bead', name: 'Revival Bead', blurb: 'Revives a fallen ally at half HP.', stock: 1, price: 3000 },
  { id: 'amrita-soda', name: 'Amrita Soda', blurb: 'Clears a status ailment from an ally.', stock: 1, price: 800 },
  { id: 'life-ointment', name: 'Life Ointment', blurb: 'Fully restores HP to an ally.', stock: 0, price: 1800 },
  { id: 'soul-food', name: 'Soul Food', blurb: 'Restores 100 SP to an ally.', stock: 0, price: 2400 },
]

export const AILMENT_ELEMENT: Record<Ailment, Element> = { burn: 'fire', shock: 'elec', freeze: 'ice', dizzy: 'psy' }
export const TECHNICAL_AGAINST: Record<Ailment, Element[]> = {
  burn: ['wind', 'nuke'],
  shock: ['phys', 'gun'],
  freeze: ['phys', 'gun'],
  dizzy: ['psy'],
}
