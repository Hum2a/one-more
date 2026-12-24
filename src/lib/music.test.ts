import { describe, expect, it } from 'vitest'
import type { BattleState } from '../engine'
import {
  MUSIC_BPM, MUSIC_STATES, beatMs, crossfadeMs, layersForIntensity, musicCueIds, musicIntensity,
  musicStateFromWorld, nextBeatAt, planTransition,
} from './music'

function battle(over: Partial<BattleState> = {}): BattleState {
  return {
    schemaVersion: 1,
    contentVersion: 'test',
    party: [{ hp: 40, maxHp: 100 } as BattleState['party'][number]],
    enemies: [{ hp: 10, maxHp: 20, down: true } as BattleState['enemies'][number]],
    round: 1,
    queue: [],
    queueIndex: 0,
    activeUid: 'a',
    phase: 'player',
    pendingOneMore: false,
    batonRank: 0,
    actedUids: [],
    items: {},
    difficulty: 'normal',
    ...over,
  } as BattleState
}

describe('adaptive music', () => {
  it('maps screens and battle pressure onto documented states', () => {
    expect(MUSIC_STATES).toEqual(['title', 'battle', 'advantage', 'danger', 'boss', 'victory', 'results'])
    expect(musicStateFromWorld({ screen: 'home', mode: 'quick', battle: null })).toBe('title')
    expect(musicStateFromWorld({ screen: 'settings', mode: 'quick', battle: null })).toBe('title')
    expect(musicStateFromWorld({ screen: 'codex', mode: 'quick', battle: null })).toBe('title')
    expect(musicStateFromWorld({ screen: 'bestiary', mode: 'quick', battle: null })).toBe('title')
    expect(musicStateFromWorld({ screen: 'preview', mode: 'quick', battle: null })).toBe('results')
    expect(musicStateFromWorld({ screen: 'battle', mode: 'quick', battle: battle({ party: [{ hp: 20, maxHp: 100 } as BattleState['party'][number]], enemies: [{ hp: 10, maxHp: 20, down: false } as BattleState['enemies'][number]] }) })).toBe('danger')
    expect(musicStateFromWorld({ screen: 'battle', mode: 'quick', battle: battle({ party: [{ hp: 80, maxHp: 100 } as BattleState['party'][number]], enemies: [{ hp: 10, maxHp: 20, down: true }, { hp: 8, maxHp: 20, down: true }] as BattleState['enemies'] }) })).toBe('advantage')
    expect(musicStateFromWorld({ screen: 'battle', mode: 'boss', battle: battle({ party: [{ hp: 90, maxHp: 100 } as BattleState['party'][number]], enemies: [{ hp: 10, maxHp: 20, down: false } as BattleState['enemies'][number]] }) })).toBe('boss')
    expect(musicStateFromWorld({ screen: 'battle', mode: 'quick', battle: battle({ phase: 'won' }) })).toBe('victory')
    expect(musicStateFromWorld({ screen: 'battle', mode: 'quick', battle: battle({ phase: 'lost' }) })).toBe('results')
  })

  it('snaps crossfades to the beat grid', () => {
    expect(beatMs(MUSIC_BPM)).toBeCloseTo(60000 / 132)
    expect(nextBeatAt(0, 120, 0)).toBe(0)
    expect(nextBeatAt(100, 120, 0)).toBe(500)
    expect(nextBeatAt(500, 120, 0)).toBe(500)
    const fade = planTransition('battle', 'danger', 100, 120, 0)
    expect(fade.atMs).toBe(500)
    expect(fade.fadeMs).toBe(crossfadeMs(120))
    expect(layersForIntensity(0)).toEqual(['rhythm'])
    expect(layersForIntensity(2)).toEqual(['rhythm', 'bass', 'lead'])
    expect(musicCueIds('battle', 1)).toContain('music.battle.bass')
    expect(musicIntensity(battle({ pendingOneMore: true }))).toBe(2)
  })
})
