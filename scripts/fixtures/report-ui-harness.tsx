/** Test-only Vite entry. Not imported by App, Worker, or the production build. */
import { useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ReportService, type Report } from '../../src/worker/reportService'
import { handleReportHttp } from '../../src/worker/reportHttp'
import { createReportClient, createReportHttpTransport } from '../../src/multiplayer/reportClient'
import { ModerationReviewPanel, ParticipantReportPanel } from '../../src/screens/moderation/ReportPanels'

let records: Report[] = []
let canReview = true
const authority = {
  async participants(matchId: string) { return matchId === 'match-demo' ? ['reporter', 'opponent'] : [] },
  async canReview(accountId: string) { return canReview && accountId === 'moderator' },
}
const service = new ReportService({
  async transact(fn) { const copy = structuredClone(records); const result = fn(copy); records = copy; return result },
}, authority)
function Fixture() {
  const [enabled, setEnabled] = useState(false)
  const [actor, setActor] = useState<string>('reporter')
  const [reviewAllowed, setReviewAllowed] = useState(true)
  const [calls, setCalls] = useState<string[]>([])
  const client = useMemo(() => createReportClient(createReportHttpTransport({
    origin: location.origin, endpoint: '/fixture-only-not-routed',
    request: async (url, init) => {
      const body = JSON.parse(String(init.body))
      setCalls((previous) => [...previous, body.operation])
      return handleReportHttp(new Request(url, { ...init, headers: { ...init.headers, origin: location.origin } }), {
        enabled: true, expectedOrigin: location.origin, authority, service, now: () => 123,
        // Synthetic principal only. No live provider, network request, or persisted identity.
        authenticate: async () => actor === 'signed-out' ? null : { accountId: actor },
      })
    },
  })), [actor])
  return <main>
    <h1>Synthetic moderation UI fixture</h1>
    <label><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} /> Enable fixture</label>
    <label htmlFor="actor">Synthetic identity</label>
    <select id="actor" value={actor} onChange={(event) => setActor(event.target.value)}>
      <option value="reporter">Match reporter</option>
      <option value="moderator">Moderator</option>
      <option value="signed-out">Signed out</option>
    </select>
    <button type="button" onClick={() => { canReview = false; setReviewAllowed(false) }} disabled={!reviewAllowed}>Revoke moderator role</button>
    <output aria-label="Synthetic request history">{calls.join(',')}</output>
    <ParticipantReportPanel enabled={enabled} client={client} sessionKey={actor} matchId="match-demo" participantLabels={{ opponent: 'Opponent' }} />
    <ModerationReviewPanel enabled={enabled} client={client} sessionKey={actor} />
  </main>
}
createRoot(document.getElementById('fixture')!).render(<Fixture />)
