/** Authored procedural effects, independent of battle rules and package assets. */
export const EFFECTS = {
  phys: { color: '#fff4dc', pattern: 'slash', count: 24 },
  gun: { color: '#ffd988', pattern: 'tracer', count: 16 },
  fire: { color: '#ff6b31', pattern: 'flame', count: 40 },
  ice: { color: '#87dcff', pattern: 'shard', count: 28 },
  elec: { color: '#f9ed43', pattern: 'zigzag', count: 36 },
  wind: { color: '#91f8be', pattern: 'spiral', count: 36 },
  psy: { color: '#df84ff', pattern: 'orbit', count: 32 },
  nuke: { color: '#ff9f42', pattern: 'ring', count: 46 },
  bless: { color: '#fff0aa', pattern: 'rise', count: 32 },
  curse: { color: '#9c69db', pattern: 'fall', count: 32 },
  almighty: { color: '#e3eeff', pattern: 'radial', count: 48 },
  'all-out': { color: '#f5ece5', pattern: 'cloud', count: 48 },
} as const
type Effect = (typeof EFFECTS)[keyof typeof EFFECTS]
export const MAX_PARTICLES = 48

export function effectFor(element: string | undefined, allOut: boolean): Effect | undefined {
  if (allOut) return EFFECTS['all-out']
  return element && Object.hasOwn(EFFECTS, element) ? EFFECTS[element as keyof typeof EFFECTS] : undefined
}

export function effectCount(effect: Effect, low: boolean): number {
  return low ? Math.min(8, effect.count) : effect.count
}

export function effectPoints(effect: Effect, progress: number, low: boolean): number[] {
  const t = Math.max(0, Math.min(1, progress))
  const count = effectCount(effect, low)
  return Array.from({ length: count }, (_, i) => {
    const f = i / Math.max(1, count - 1)
    const a = f * Math.PI * 2
    const c = Math.cos(a), s = Math.sin(a)
    const radius = 0.2 + t * 1.4
    switch (effect.pattern) {
      case 'slash': return [(f - 0.5) * 2.5, (f - 0.5) * 1.5, s * 0.25]
      case 'tracer': return [(f - 0.5) * 1.1, Math.sin(i * 2) * 0.1, -f * 2.4 * t]
      case 'flame': return [c * radius * 0.65, f * 1.8 * t, s * radius * 0.65]
      case 'shard': return [c * radius, (i % 5) * 0.24 - 0.4, s * radius]
      case 'zigzag': return [(i % 2 ? 1 : -1) * 0.5 * t, f * 2.4 - 1.2, Math.sin(f * 15) * 0.3]
      case 'spiral': return [Math.cos(a + t * 5) * radius, f * 1.6 - 0.4, Math.sin(a + t * 5) * radius]
      case 'orbit': return [Math.cos(a + t * 4) * radius, Math.sin(a + t * 4) * radius, 0.15 * s]
      case 'ring': return [c * radius * 1.4, 0.12, s * radius * 1.4]
      case 'rise': return [c * 0.5, (f + t) * 1.1 - 0.4, s * 0.5]
      case 'fall': return [c * radius, 0.8 - (f + t), s * radius]
      case 'radial': return [c * radius, s * radius, Math.sin(i * 1.7) * radius]
      case 'cloud': return [c * (0.3 + (i % 4) * 0.3) * t, s * 0.9, Math.sin(a * 3) * t]
    }
  }).flat()
}

/** Freeze, brawl, and finisher use the same <950 ms timeline as the HUD. */
export function allOutPhase(progress: number): 'freeze' | 'brawl' | 'finisher' {
  return progress < 0.2 ? 'freeze' : progress < 0.78 ? 'brawl' : 'finisher'
}
