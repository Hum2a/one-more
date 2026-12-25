import type { ReportAuthority, ReportService } from './reportService'
import { parseReportReply, parseReportRequest, validIdentifier, type ReportErrorCode, type ReportReply, type ReportResult } from '../multiplayer/reportProtocol'

/** Only an authenticated server integration may construct this adapter.
 * It is deliberately NOT routed or enabled by the production Worker. */
export interface ReportHttpOptions {
  enabled?: boolean
  expectedOrigin: string
  /** Verify the session server-side, including revocation. Never trust a body/header account ID. */
  authenticate(request: Request): Promise<{ accountId: string } | null>
  authority: ReportAuthority
  service: ReportService
  now(): number
}

const BODY_LIMIT = 4 * 1024
const HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
function reply(body: ReportReply, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: HEADERS })
}
function fail(error: ReportErrorCode, status: number): Response {
  return reply({ ok: false, error }, status)
}
function success(result: ReportResult): Response {
  // Serialize only public contract fields, even if a backing store has extra columns.
  const validated = parseReportReply({ ok: true, result })
  return validated?.ok ? reply(validated, 200) : fail('server_error', 503)
}
async function readBody(request: Request): Promise<unknown> {
  if (Number(request.headers.get('content-length') ?? 0) > BODY_LIMIT) throw new RangeError('body too large')
  const reader = request.body?.getReader()
  if (!reader) throw new Error('empty body')
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let value = ''
  try {
    while (true) {
      const { value: chunk, done } = await reader.read()
      if (done) break
      size += chunk.byteLength
      if (size > BODY_LIMIT) { void reader.cancel().catch(() => {}); throw new RangeError('body too large') }
      value += decoder.decode(chunk, { stream: true })
    }
    return JSON.parse(value + decoder.decode())
  } finally { reader.releaseLock() }
}

export async function handleReportHttp(request: Request, options: ReportHttpOptions): Promise<Response> {
  if (options.enabled !== true) return fail('disabled', 404)
  if (request.method !== 'POST') return fail('invalid', 405)
  // Strict same-origin POST: no wildcard CORS, no header identity, no origin-less cookie requests.
  let expected: URL
  try { expected = new URL(options.expectedOrigin) } catch { return fail('disabled', 404) }
  if (expected.origin !== options.expectedOrigin || new URL(request.url).origin !== expected.origin ||
      request.headers.get('origin') !== expected.origin) return fail('forbidden', 403)
  if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') return fail('invalid', 415)
  let principal: Awaited<ReturnType<ReportHttpOptions['authenticate']>>
  try { principal = await options.authenticate(request) } catch { return fail('unavailable', 503) }
  if (!principal || !validIdentifier(principal.accountId)) return fail('unauthenticated', 401)
  const actor = principal.accountId
  let body: unknown
  try { body = await readBody(request) } catch (error) { return fail('invalid', error instanceof RangeError ? 413 : 400) }
  const input = parseReportRequest(body)
  if (!input) return fail('invalid', 400)
  try {
    switch (input.operation) {
      case 'capabilities': {
        const canReview = await options.authority.canReview(actor)
        const players = input.matchId ? await options.authority.participants(input.matchId) : []
        const targets = players.includes(actor)
          ? [...new Set(players.filter((id) => id !== actor && validIdentifier(id)))].slice(0, 100)
          : []
        return success({ operation: 'capabilities', capabilities: { canReview: canReview === true, targets } })
      }
      case 'submit': {
        const now = options.now()
        if (!Number.isFinite(now) || now < 0) return fail('server_error', 503)
        const reportId = await options.service.report(actor, input.subjectId, input.matchId, input.kind, input.detail, now)
        return success({ operation: 'submit', reportId })
      }
      case 'queue':
        return success({ operation: 'queue', reports: await options.service.reviewQueue(actor) })
      case 'resolve':
        return await options.service.resolve(actor, input.reportId, input.resolution)
          ? success({ operation: 'resolve' }) : fail('conflict', 409)
    }
  } catch (error) {
    // These are the exact ReportService domain errors; never echo raw exceptions to the client.
    const message = error instanceof Error ? error.message : ''
    if (message === 'Forbidden') return fail('forbidden', 403)
    if (message === 'Invalid report') return fail('invalid', 400)
    if (message === 'Match unavailable') return fail('unavailable', 404)
    if (message === 'Report limit reached') return fail('rate_limited', 429)
    return fail('server_error', 503)
  }
}
