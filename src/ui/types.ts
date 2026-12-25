import type { Element } from '../game/data'

export type Mode = 'quick' | 'waves' | 'boss' | 'palace' | 'mementos' | 'challenge'
export type Menu = 'main' | 'skills' | 'items' | 'baton'
export type Screen = 'home' | 'preview' | 'battle' | 'settings' | 'codex' | 'bestiary' | 'palace' | 'mementos' | 'challenge' | 'profile' | 'compendium' | 'hotseat' | 'lobby' | 'online' | 'raid' | 'shop'

export interface Pending {
  action: 'attack' | 'gun' | 'down-shot' | 'skill' | 'item'
  skillId?: string
  itemId?: string
  side: 'party' | 'enemy'
  reviveOnly?: boolean
}

export interface Anim {
  actorUid?: string
  targetUids: string[]
  participantUids?: string[]
  element?: Element
  kind: string
  /** Engine event kind that triggered the anim (weak/crit even when kind is skill). */
  impact?: string
  key: number
}

export interface Popup {
  amount?: number
  label: string
  key: number
}
