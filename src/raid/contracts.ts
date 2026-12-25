import type { Action, BattleEvent, Phase } from '../engine'

export interface RaidOption {
  /** User-visible target or explicit whole-party/self action. */
  label: string
  action: Action
}
export interface RaidCommand {
  id: string
  label: string
  cost?: string
  options: RaidOption[]
}
export interface RaidUnit {
  uid: string
  name: string
  hp: number
  maxHp: number
  sp: number
  maxSp: number
  down: boolean
  guarding: boolean
  fled: boolean
  boss: boolean
}
export interface RaidView {
  version: number
  round: number
  phase: Phase
  activeUid: string
  deadlineMs?: number
  abandoned: boolean
  party: (RaidUnit & { skills: string[]; ammo: number })[]
  enemies: (RaidUnit & { discovered: Record<string, string> })[]
  controllers: { uid: string; you: boolean; ai: boolean }[]
  canAct: boolean
  pendingOneMore: boolean
  /** Owner-specific, server-derived list; never trust client-side generation. */
  commands: RaidCommand[]
}
export type RaidPublicEvent = Pick<BattleEvent, 'kind' | 'text' | 'targetUid' | 'actorUid' | 'participantUids' | 'amount'>
export interface RaidSnapshot { view: RaidView; events: readonly RaidPublicEvent[] }
export interface RaidSubmission { expectedVersion: number; actionId: string; action: Action }
export interface RaidController {
  getSnapshot(): RaidSnapshot
  subscribe(listener: () => void): () => void
  /** Account authority belongs to the injected connection, never the submission. */
  submit(request: RaidSubmission): Promise<{ accepted: boolean }>
  now(): number
}
