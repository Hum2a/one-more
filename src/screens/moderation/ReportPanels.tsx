import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { Report, ReportKind } from '../../worker/reportService'
import { ReportClientError, type ReportClient } from '../../multiplayer/reportClient'
import { REPORT_DETAIL_LIMIT, REPORT_KINDS, validMatchId, validReportDetail, type ReportResolution } from '../../multiplayer/reportProtocol'
import './reportPanels.css'

const KIND_LABEL: Record<ReportKind, string> = {
  cheating: 'Cheating', collusion: 'Collusion or win-trading', harassment: 'Harassment', other: 'Other',
}
function message(error: unknown): string {
  if (!(error instanceof ReportClientError)) return 'Reporting is temporarily unavailable. Try again later.'
  switch (error.code) {
    case 'rate_limited': return 'The daily report limit has been reached. Try again later.'
    case 'conflict': return 'This report was already reviewed. Refresh the queue.'
    case 'invalid': return 'Check the selected participant and report details.'
    case 'unauthenticated': return 'Sign in again to continue.'
    case 'forbidden': case 'disabled': case 'unavailable': return 'This action is unavailable.'
    default: return 'Reporting is temporarily unavailable. Try again later.'
  }
}
function accessLost(error: unknown): boolean {
  return error instanceof ReportClientError && ['forbidden', 'unauthenticated', 'disabled', 'unavailable'].includes(error.code)
}

/** The host must explicitly enable and inject an authenticated session-scoped client.
 * Changing the session key unmounts all private content and pending operations.
 * Never derive this enablement from query params or local storage. */
export interface ReportPanelAccess {
  enabled?: boolean
  client?: ReportClient
  sessionKey?: string
}
export interface ParticipantReportProps extends ReportPanelAccess {
  matchId: string
  /** Labels supplied from the already-authorized match view. Never used as authority. */
  participantLabels?: Readonly<Record<string, string>>
}
export function ParticipantReportPanel(props: ParticipantReportProps) {
  if (props.enabled !== true || !props.client || !props.sessionKey || !validMatchId(props.matchId)) return null
  return <ParticipantReportForm key={JSON.stringify([props.sessionKey, props.matchId])}
    client={props.client} matchId={props.matchId} participantLabels={props.participantLabels} />
}
function ParticipantReportForm({ client, matchId, participantLabels }: {
  client: ReportClient
  matchId: string
  participantLabels?: Readonly<Record<string, string>>
}) {
  const id = useId()
  const [availability, setAvailability] = useState<{ client: ReportClient; targets: string[] } | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [subjectId, setSubjectId] = useState('')
  const [kind, setKind] = useState<ReportKind>('cheating')
  const [detail, setDetail] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const submission = useRef<AbortController | null>(null)
  const ready = availability?.client === client
  const targets = ready ? availability.targets : []
  useEffect(() => {
    const controller = new AbortController()
    setLoaded(false); setAvailability(null); setNotice(''); setError(''); setDetail(''); setSubjectId(''); setBusy(false)
    void client.capabilities(matchId, controller.signal).then((capabilities) => {
      if (controller.signal.aborted) return
      setAvailability({ client, targets: capabilities.targets })
      setSubjectId(capabilities.targets[0] ?? '')
      setLoaded(true)
    }).catch((reason) => {
      if (controller.signal.aborted) return
      setError(message(reason)); setLoaded(true)
    })
    return () => { controller.abort(); submission.current?.abort(); submission.current = null }
  }, [client, matchId])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!ready || submission.current || !targets.includes(subjectId) || !validReportDetail(detail)) return
    const controller = new AbortController()
    submission.current = controller
    setBusy(true); setError(''); setNotice('')
    try {
      await client.submit(matchId, subjectId, kind, detail, controller.signal)
      if (controller.signal.aborted) return
      setDetail('')
      setNotice('Report received. A moderator can review it. No automatic sanction is applied.')
    } catch (reason) {
      if (controller.signal.aborted) return
      if (accessLost(reason)) { setAvailability(null); setDetail(''); setSubjectId('') }
      setError(message(reason))
    } finally {
      if (submission.current === controller) { submission.current = null; setBusy(false) }
    }
  }
  return <section className="report-panel" aria-labelledby={`${id}-heading`}>
    <h2 id={`${id}-heading`}>Report a match participant</h2>
    <p role="status" aria-live="polite">{notice || (!loaded ? 'Checking reporting access…' : '')}</p>
    {error && <p role="alert">{error}</p>}
    {loaded && !targets.length && !error && <p>Reporting is unavailable for this match.</p>}
    {targets.length > 0 && <form onSubmit={submit}>
      <p id={`${id}-privacy`}>Only report conduct from this match. Details go to authorized moderators. Do not include personal or contact information.</p>
      <label htmlFor={`${id}-target`}>Participant</label>
      <select id={`${id}-target`} value={subjectId} onChange={(event) => setSubjectId(event.target.value)} required disabled={busy}>
        {targets.map((target, index) => <option key={target} value={target}>{participantLabels && Object.hasOwn(participantLabels, target) ? participantLabels[target] : `Match participant ${index + 1}`}</option>)}
      </select>
      <label htmlFor={`${id}-kind`}>Reason</label>
      <select id={`${id}-kind`} value={kind} onChange={(event) => setKind(event.target.value as ReportKind)} disabled={busy}>
        {REPORT_KINDS.map((value) => <option key={value} value={value}>{KIND_LABEL[value]}</option>)}
      </select>
      <label htmlFor={`${id}-detail`}>Details (optional)</label>
      <textarea id={`${id}-detail`} value={detail} onChange={(event) => setDetail(event.target.value)}
        maxLength={REPORT_DETAIL_LIMIT} aria-describedby={`${id}-privacy ${id}-count`} rows={4} disabled={busy} />
      <p id={`${id}-count`}>{detail.length}/{REPORT_DETAIL_LIMIT} characters</p>
      <button type="submit" disabled={busy || !targets.includes(subjectId) || !validReportDetail(detail)}>{busy ? 'Submitting…' : 'Submit report'}</button>
    </form>}
  </section>
}

export function ModerationReviewPanel(props: ReportPanelAccess) {
  if (props.enabled !== true || !props.client || !props.sessionKey) return null
  return <ReviewQueue key={props.sessionKey} client={props.client} />
}
function ReviewQueue({ client }: { client: ReportClient }) {
  const id = useId()
  const [queue, setQueue] = useState<{ client: ReportClient; reports: Report[] } | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [decision, setDecision] = useState<{ id: string; resolution: ReportResolution } | null>(null)
  const inFlight = useRef<AbortController | null>(null)
  const queueForClient = queue?.client === client ? queue : null
  const reportRef = useRef<HTMLHeadingElement | null>(null)
  async function refresh() {
    if (inFlight.current) return
    const controller = new AbortController()
    inFlight.current = controller
    setLoaded(false); setBusy(true); setQueue(null); setDecision(null); setError('')
    try {
      const capabilities = await client.capabilities(undefined, controller.signal)
      if (controller.signal.aborted) return
      // Role is verified server-side, not accepted from a prop or URL flag.
      if (!capabilities.canReview) { setLoaded(true); return }
      const reports = await client.queue(controller.signal)
      if (controller.signal.aborted) return
      setQueue({ client, reports }); setLoaded(true)
    } catch (reason) {
      if (!controller.signal.aborted) { setError(message(reason)); setLoaded(true) }
    } finally {
      if (inFlight.current === controller) { inFlight.current = null; setBusy(false) }
    }
  }
  useEffect(() => {
    setNotice('')
    void refresh()
    return () => { inFlight.current?.abort(); inFlight.current = null }
  }, [client]) // client identity is the authenticated transport scope
  async function resolve() {
    if (!decision || !queueForClient || inFlight.current || !queueForClient.reports.some((report) => report.id === decision.id)) return
    const controller = new AbortController()
    inFlight.current = controller
    setBusy(true); setError(''); setNotice('')
    try {
      await client.resolve(decision.id, decision.resolution, controller.signal)
      if (controller.signal.aborted) return
      setQueue((current) => current?.client === client ? { ...current, reports: current.reports.filter((report) => report.id !== decision.id) } : null)
      setNotice(decision.resolution === 'dismissed' ? 'Report dismissed.' : 'Report escalated for separate review. No sanction applied.')
      setDecision(null)
      reportRef.current?.focus()
    } catch (reason) {
      if (controller.signal.aborted) return
      // A failed permission, stale record, malformed response or transport error
      // invalidates the displayed queue; only a fresh authorized read restores it.
      setQueue(null); setDecision(null)
      setError(message(reason))
    } finally {
      if (inFlight.current === controller) { inFlight.current = null; setBusy(false) }
    }
  }
  return <section className="report-panel" aria-labelledby={`${id}-heading`}>
    <h2 id={`${id}-heading`} ref={reportRef} tabIndex={-1}>Moderation queue</h2>
    <p role="status" aria-live="polite">{notice || (!loaded ? 'Checking moderator access…' : '')}</p>
    {error && <p role="alert">{error}</p>}
    {loaded && !queueForClient && !error && <p>Moderator access is required.</p>}
    <button type="button" onClick={() => { setNotice(''); void refresh() }} disabled={busy}>Refresh queue</button>
    {queueForClient && <>
      <p>Oldest pending reports first (up to 100). Review records only; no account penalties are applied here.</p>
      {!queueForClient.reports.length && <p>No pending reports.</p>}
      <ul className="report-list">
        {queueForClient.reports.map((report) => <li key={report.id}>
          <article aria-label={`Report: ${KIND_LABEL[report.kind]}`}>
            <h3>{KIND_LABEL[report.kind]}</h3>
            <dl>
              <div><dt>Match</dt><dd>{report.matchId}</dd></div>
              <div><dt>Reported account</dt><dd>{report.subjectId}</dd></div>
              <div><dt>Reporting account</dt><dd>{report.reporterId}</dd></div>
              <div><dt>Created</dt><dd><time dateTime={new Date(report.createdAtMs).toISOString()}>{new Date(report.createdAtMs).toLocaleString()}</time></dd></div>
            </dl>
            <p className="report-detail">{report.detail || 'No additional details.'}</p>
            <div className="report-actions">
              <button type="button" disabled={busy} onClick={() => setDecision({ id: report.id, resolution: 'dismissed' })}>Dismiss</button>
              <button type="button" disabled={busy} onClick={() => setDecision({ id: report.id, resolution: 'escalated' })}>Escalate</button>
            </div>
            {decision?.id === report.id && <div className="report-confirm" role="group" aria-label="Confirm report resolution">
              <p>{decision.resolution === 'dismissed' ? 'Dismiss this report?' : 'Escalate this report for separate review?'}</p>
              <button type="button" disabled={busy} onClick={() => void resolve()}>Confirm {decision.resolution === 'dismissed' ? 'dismissal' : 'escalation'}</button>
              <button type="button" disabled={busy} onClick={() => setDecision(null)}>Cancel</button>
            </div>}
          </article>
        </li>)}
      </ul>
    </>}
  </section>
}
