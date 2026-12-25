/** Test-only Vite entry. Not imported by App, Worker, or the production build. */
import { useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { createReportClient, createReportHttpTransport } from '../../src/multiplayer/reportClient'
import { ModerationReviewPanel, ParticipantReportPanel } from '../../src/screens/moderation/ReportPanels'

function Fixture() {
  const [enabled, setEnabled] = useState(false)
  const [actor, setActor] = useState<string>('reporter')
  const [session] = useState(() => crypto.randomUUID())
  const [reviewAllowed, setReviewAllowed] = useState(true)
  const [calls, setCalls] = useState<string[]>([])
  const client = useMemo(() => createReportClient(createReportHttpTransport({
    origin: location.origin, endpoint: '/fixture-only-not-routed',
    request: async (url, init) => {
      const body = JSON.parse(String(init.body))
      setCalls((previous) => [...previous, body.operation])
      // Browser sends the real Origin header to the test-only local middleware.
      // These synthetic identity headers are never part of the real adapter.
      return fetch(url, { ...init, headers: { ...init.headers, 'x-fixture-actor': actor, 'x-fixture-session': session } })
    },
  })), [actor, session])
  return <main>
    <h1>Synthetic moderation UI fixture</h1>
    <label><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} /> Enable fixture</label>
    <label htmlFor="actor">Synthetic identity</label>
    <select id="actor" value={actor} onChange={(event) => setActor(event.target.value)}>
      <option value="reporter">Match reporter</option>
      <option value="moderator">Moderator</option>
      <option value="signed-out">Signed out</option>
    </select>
    <button type="button" disabled={!reviewAllowed} onClick={async () => {
      const response = await fetch('/fixture-only-revoke', {
        method: 'POST', headers: { 'x-fixture-actor': actor, 'x-fixture-session': session },
      })
      if (response.ok) setReviewAllowed(false)
    }}>Revoke moderator role</button>
    <output aria-label="Synthetic request history">{calls.join(',')}</output>
    <ParticipantReportPanel enabled={enabled} client={client} sessionKey={actor} matchId="match-demo" participantLabels={{ opponent: 'Opponent' }} />
    <ModerationReviewPanel enabled={enabled} client={client} sessionKey={actor} />
  </main>
}
createRoot(document.getElementById('fixture')!).render(<Fixture />)
