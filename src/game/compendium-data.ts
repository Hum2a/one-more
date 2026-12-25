/** Simulator roster metadata, shared by recall, validation and fusion. */
export const PERSONA_STOCK_LIMIT = 8
export const RECALL_PRICING = { minimum: 100, perStat: 12, roundTo: 100 } as const
export const PERSONA_ARCANA = {
  arsene: 'Fool', slime: 'Chariot', 'jack-frost': 'Magician', mothman: 'Moon',
  diego: 'Emperor', 'black-frost': 'Fool', lucy: 'Lovers', cendrillon: 'Faith',
  quetzalcoatl: 'Sun', gorokichi: 'Chariot', loki: 'Fool', necronomicon: 'Hermit',
  ella: 'Empress', celestine: 'Priestess', pandora: 'Hope', valjean: 'Apostle',
  fafnir: 'Hermit', hereward: 'Justice', lucifer: 'Judgement',
} as const
export type Arcana = typeof PERSONA_ARCANA[keyof typeof PERSONA_ARCANA]
export function arcanaOf(id: string): Arcana | undefined {
  return Object.hasOwn(PERSONA_ARCANA, id) ? PERSONA_ARCANA[id as keyof typeof PERSONA_ARCANA] : undefined
}
