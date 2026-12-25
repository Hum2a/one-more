import { type Arcana, PERSONA_ARCANA } from './compendium-data'

/** Original game-balance table; deliberately not a copied commercial-game fusion chart. */
export const FUSION_ARCANA: readonly Arcana[] = [...new Set(Object.values(PERSONA_ARCANA))].sort()
export const FUSION_CHART = Object.fromEntries(FUSION_ARCANA.map((a, i) => [a,
  Object.fromEntries(FUSION_ARCANA.map((b, j) => [b, FUSION_ARCANA[(i + j + 1) % FUSION_ARCANA.length]])) as Record<Arcana, Arcana>,
])) as Record<Arcana, Record<Arcana, Arcana>>
export const SPECIAL_FUSIONS = [{ ingredients: ['jack-frost', 'slime'], result: 'black-frost' }] as const
