import { useState, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { RaidBoard } from './RaidBoard'
import { createLocalRaid } from './localRaid'

// Vite dev-only browser test harness. Not in production index or build entries.
if (!import.meta.env.DEV) throw new Error('Local fixture unavailable')
let offset = 0
const host = createLocalRaid({
  members: ['joker', 'skull', 'panther', 'mona'].map((partyId, i) => ({ accountId: 'local-' + i, partyId })),
  bossId: 'gilded-automaton', seed: 47, difficulty: 'easy',
}, () => Date.now() + offset)
const seats = Array.from({ length: 4 }, (_, i) => host.controller('local-' + i))

function Fixture() {
  const [seat, setSeat] = useState(0)
  const { view } = useSyncExternalStore(seats[0].subscribe, seats[0].getSnapshot)
  const active = view.controllers.findIndex((slot) => slot.uid === view.activeUid)
  return <>
    <header aria-label="Local test controls" style={{ display:'flex',flexWrap:'wrap',gap:8,alignItems:'center',margin:'0 auto .6rem',maxWidth:'66rem' }}>
      {seats.map((_, index) => <button type="button" key={index} aria-pressed={seat === index} onClick={() => setSeat(index)}>Seat {index + 1}</button>)}
      <button type="button" onClick={() => host.connect('local-' + seat, false)}>Disconnect selected seat</button>
      <button type="button" onClick={() => host.connect('local-' + seat, true)}>Reconnect selected seat</button>
      <button type="button" onClick={() => { offset += 45001; host.advance() }}>Advance host clock</button>
      <output aria-label="Local active seat">{active + 1}</output>
      <output aria-label="Local state version">{view.version}</output>
    </header>
    <RaidBoard key={seat} controller={seats[seat]} />
  </>
}
createRoot(document.getElementById('root')!).render(<Fixture />)
