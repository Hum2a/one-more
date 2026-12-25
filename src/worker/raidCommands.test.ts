import { describe, expect, it } from 'vitest'
import { SKILLS } from '../game/data'
import { RaidRoom } from './raidRoom'

const members = [{ accountId: 'a', partyId: 'joker' }, { accountId: 'b', partyId: 'skull' }, { accountId: 'c', partyId: 'panther' }, { accountId: 'd', partyId: 'mona' }]
const config = { members, bossId: 'gilded-automaton', seed: 47, difficulty: 'easy' as const }
describe('raid authority command gate', () => {
  it('cannot spend an action or alter a turn using unowned skills, wrong targets, or missing items', () => {
    const room = RaidRoom.create(config, 0)
    room.advance(0)
    const before = room.serialize()
    const actor = before.slots.find((slot) => slot.uid === before.state.activeUid)!
    const unit = before.state.party.find((u) => u.uid === actor.uid)!
    const unownedSkill = Object.values(SKILLS).find((skill) => skill.kind === 'damage' && skill.target === 'enemy' && !unit.skills.includes(skill.id))!
    const targetUid = before.state.enemies[0].uid
    const tampered = [
      { type: 'skill', skillId: unownedSkill.id, targetUid },
      { type: 'attack', targetUid: unit.uid },
      { type: 'gun', targetUid: 'non-existent' },
      { type: 'item', itemId: 'not-a-real-item', targetUid: unit.uid },
      { type: 'all-out' },
    ]
    for (const [i, action] of tampered.entries()) {
      expect(room.act(actor.accountId, before.version, 'invalid-' + i, action, 1)).toEqual({ accepted: false, events: [] })
      expect(room.serialize()).toEqual(before)
    }
    const view = room.view(actor.accountId)
    expect(view.commands.some((row) => row.id === 'skill-' + unownedSkill.id)).toBe(false)
    const legal = view.commands.find((row) => row.id === 'attack')!.options[0].action
    expect(room.act(actor.accountId, before.version, 'verified', legal, 1).accepted).toBe(true)
    expect(room.serialize().version).toBeGreaterThan(before.version)
  })
  it('projects eligible Baton recipients only to the active owner', () => {
    const initial = RaidRoom.create(config, 0).serialize()
    initial.state.phase = 'player'
    initial.state.activeUid = initial.state.party[0].uid
    initial.state.pendingOneMore = true
    initial.state.actedUids = [initial.state.party[2].uid]
    initial.state.party[3].down = true
    const room = new RaidRoom(initial)
    const baton = room.view('a').commands.find((command) => command.id === 'baton')!
    expect(baton.options.map((o) => o.action)).toEqual([{ type: 'baton', targetUid: initial.state.party[1].uid }])
    expect(room.view('b').commands).toEqual([])
    expect(room.act('a', 0, 'bad-baton', { type: 'baton', targetUid: initial.state.party[2].uid }, 1).accepted).toBe(false)
    expect(room.act('a', 0, 'good-baton', baton.options[0].action, 2).accepted).toBe(true)
    expect(room.view('b').canAct).toBe(true)
    expect(room.view('b').deadlineMs).toBe(45_002)
    expect(room.view('a').commands).toEqual([])
  })
})
