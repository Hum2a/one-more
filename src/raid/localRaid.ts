import { RaidRoom, type RaidConfig } from '../worker/raidRoom'
import type { RaidController, RaidPublicEvent, RaidSnapshot } from './contracts'

/** Local-only simulation/test host. Only the injected owner-specific controller
 * reaches a board. Never ship the in-process authority as a network endpoint. */
export function createLocalRaid(config: RaidConfig, clock: () => number = Date.now) {
  const room = RaidRoom.create(config, clock())
  const accounts = config.members.map((member) => member.accountId)
  const listeners = new Set<() => void>()
  let events: RaidPublicEvent[] = []
  const snapshots = new Map<string, RaidSnapshot>()
  const append = (next: RaidPublicEvent[]) => {
    // Copy only the public event fields, not a persisted battle or seed.
    events = [...events, ...next.map(({ kind, text, targetUid, actorUid, participantUids, amount }) => ({
      kind, text, targetUid, actorUid, participantUids: participantUids?.slice(), amount,
    }))].slice(-40)
  }
  const refresh = () => {
    for (const account of accounts) snapshots.set(account, { view: room.view(account), events: events.slice() })
    for (const listener of listeners) listener()
  }
  const advance = () => { append(room.advance(clock())); refresh() }
  const connect = (account: string, connected: boolean) => {
    room.setConnected(account, connected)
    advance()
  }
  const controller = (account: string): RaidController => {
    if (!accounts.includes(account)) throw new Error('Raid unavailable')
    return {
      now: clock,
      getSnapshot: () => snapshots.get(account)!,
      subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener) } },
      async submit({ expectedVersion, actionId, action }) {
        const result = room.act(account, expectedVersion, actionId, action, clock())
        append(result.events)
        // Stale/expired requests cannot make the clock authoritative; this is
        // trusted local host progression, not client time passed in a message.
        append(room.advance(clock()))
        refresh()
        return { accepted: result.accepted }
      },
    }
  }
  advance()
  return { controller, advance, connect }
}
