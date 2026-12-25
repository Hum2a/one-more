import type { Report, ReportKind } from '../worker/reportService'
import {
  parseReportReply, parseReportRequest, type ReportCapabilities, type ReportErrorCode,
  type ReportRequest, type ReportResolution, type ReportResult,
} from './reportProtocol'

export type ReportTransport = (request: ReportRequest, signal?: AbortSignal) => Promise<Response>
export interface ReportClient {
  capabilities(matchId?: string, signal?: AbortSignal): Promise<ReportCapabilities>
  submit(matchId: string, subjectId: string, kind: ReportKind, detail: string, signal?: AbortSignal): Promise<string>
  queue(signal?: AbortSignal): Promise<Report[]>
  resolve(reportId: string, resolution: ReportResolution, signal?: AbortSignal): Promise<void>
}

export class ReportClientError extends Error {
  readonly code: ReportErrorCode
  constructor(code: ReportErrorCode) {
    super('Report request failed')
    this.code = code
  }
}

/** Explicit injection only: no default URL, auth token or global fetch. */
export function createReportHttpTransport(options: {
  origin: string
  endpoint: string
  request: (url: string, init: RequestInit) => Promise<Response>
}): ReportTransport {
  const origin = new URL(options.origin)
  const endpoint = new URL(options.endpoint, origin)
  if (origin.origin !== options.origin || endpoint.origin !== origin.origin || endpoint.search || endpoint.hash ||
      endpoint.username || endpoint.password || !['http:', 'https:'].includes(endpoint.protocol)) throw new Error('Invalid report endpoint')
  return (request, signal) => options.request(endpoint.href, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    body: JSON.stringify(request), signal,
  })
}
export function createReportClient(transport: ReportTransport): ReportClient {
  async function send(input: ReportRequest, signal?: AbortSignal): Promise<ReportResult> {
    const request = parseReportRequest(input)
    if (!request) throw new ReportClientError('invalid')
    let response: Response
    try { response = await transport(request, signal) } catch {
      if (signal?.aborted) throw new ReportClientError('unavailable')
      throw new ReportClientError('server_error')
    }
    const result = parseReportReply(await response.json().catch(() => null))
    if (!result) throw new ReportClientError('server_error')
    if (!result.ok) throw new ReportClientError(result.error)
    if (!response.ok || result.result.operation !== request.operation) throw new ReportClientError('server_error')
    return result.result
  }
  return {
    async capabilities(matchId, signal) {
      const result = await send({ operation: 'capabilities', ...(matchId === undefined ? {} : { matchId }) }, signal)
      if (result.operation !== 'capabilities') throw new ReportClientError('server_error')
      return result.capabilities
    },
    async submit(matchId, subjectId, kind, detail, signal) {
      const result = await send({ operation: 'submit', matchId, subjectId, kind, detail }, signal)
      if (result.operation !== 'submit') throw new ReportClientError('server_error')
      return result.reportId
    },
    async queue(signal) {
      const result = await send({ operation: 'queue' }, signal)
      if (result.operation !== 'queue') throw new ReportClientError('server_error')
      return result.reports
    },
    async resolve(reportId, resolution, signal) {
      const result = await send({ operation: 'resolve', reportId, resolution }, signal)
      if (result.operation !== 'resolve') throw new ReportClientError('server_error')
    },
  }
}
