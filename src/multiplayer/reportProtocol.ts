import type { Report, ReportKind } from '../worker/reportService'

export const REPORT_KINDS = ['cheating', 'collusion', 'harassment', 'other'] as const satisfies readonly ReportKind[]
export const REPORT_DETAIL_LIMIT = 500
export type ReportResolution = NonNullable<Report['resolution']>
export type ReportRequest =
  | { operation: 'capabilities'; matchId?: string }
  | { operation: 'submit'; matchId: string; subjectId: string; kind: ReportKind; detail: string }
  | { operation: 'queue' }
  | { operation: 'resolve'; reportId: string; resolution: ReportResolution }

export interface ReportCapabilities {
  canReview: boolean
  targets: string[]
}
export type ReportResult =
  | { operation: 'capabilities'; capabilities: ReportCapabilities }
  | { operation: 'submit'; reportId: string }
  | { operation: 'queue'; reports: Report[] }
  | { operation: 'resolve' }

export const REPORT_ERRORS = ['disabled', 'unauthenticated', 'forbidden', 'invalid', 'unavailable', 'rate_limited', 'conflict', 'server_error'] as const
export type ReportErrorCode = typeof REPORT_ERRORS[number]
export type ReportReply = { ok: true; result: ReportResult } | { ok: false; error: ReportErrorCode }

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
function keys(value: Record<string, unknown>, allowed: string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key))
}
export function validMatchId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value)
}
export function validIdentifier(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 256 &&
    !Array.from(value).some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127)
}
export function validReportDetail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= REPORT_DETAIL_LIMIT &&
    !Array.from(value).some((ch) => ch.charCodeAt(0) < 32 && !['\n', '\r', '\t'].includes(ch))
}
function kind(value: unknown): value is ReportKind {
  return REPORT_KINDS.includes(value as ReportKind)
}
function resolution(value: unknown): value is ReportResolution {
  return value === 'dismissed' || value === 'escalated'
}
export function parseReportRequest(value: unknown): ReportRequest | null {
  if (!object(value)) return null
  switch (value.operation) {
    case 'capabilities':
      if (!keys(value, ['operation', 'matchId']) || (value.matchId !== undefined && !validMatchId(value.matchId))) return null
      return { operation: 'capabilities', ...(value.matchId === undefined ? {} : { matchId: value.matchId }) }
    case 'submit':
      if (!keys(value, ['operation', 'matchId', 'subjectId', 'kind', 'detail']) ||
          !validMatchId(value.matchId) || !validIdentifier(value.subjectId) || !kind(value.kind) || !validReportDetail(value.detail)) return null
      return { operation: 'submit', matchId: value.matchId, subjectId: value.subjectId, kind: value.kind, detail: value.detail }
    case 'queue':
      return keys(value, ['operation']) ? { operation: 'queue' } : null
    case 'resolve':
      if (!keys(value, ['operation', 'reportId', 'resolution']) || !validIdentifier(value.reportId) || !resolution(value.resolution)) return null
      return { operation: 'resolve', reportId: value.reportId, resolution: value.resolution }
    default:
      return null
  }
}
function parseReport(value: unknown): Report | null {
  if (!object(value) || !validIdentifier(value.id) || !validMatchId(value.matchId) ||
      !validIdentifier(value.reporterId) || !validIdentifier(value.subjectId) ||
      !kind(value.kind) || !validReportDetail(value.detail) ||
      typeof value.createdAtMs !== 'number' || !Number.isFinite(value.createdAtMs) || value.createdAtMs < 0 || value.createdAtMs > 8.64e15 ||
      value.status !== 'pending' || value.resolution !== undefined) return null
  return { id: value.id, matchId: value.matchId, reporterId: value.reporterId, subjectId: value.subjectId,
    kind: value.kind, detail: value.detail, createdAtMs: value.createdAtMs, status: 'pending' }
}
export function parseReportReply(value: unknown): ReportReply | null {
  if (!object(value)) return null
  if (value.ok === false && REPORT_ERRORS.includes(value.error as ReportErrorCode)) {
    return { ok: false, error: value.error as ReportErrorCode }
  }
  if (value.ok !== true || !object(value.result)) return null
  const result = value.result
  switch (result.operation) {
    case 'capabilities': {
      const c = result.capabilities
      if (!object(c) || typeof c.canReview !== 'boolean' || !Array.isArray(c.targets) || c.targets.length > 100 ||
          !c.targets.every(validIdentifier) || new Set(c.targets).size !== c.targets.length) return null
      return { ok: true, result: { operation: 'capabilities', capabilities: { canReview: c.canReview, targets: [...c.targets] } } }
    }
    case 'submit':
      return validIdentifier(result.reportId) ? { ok: true, result: { operation: 'submit', reportId: result.reportId } } : null
    case 'queue': {
      if (!Array.isArray(result.reports) || result.reports.length > 100) return null
      const reports: Report[] = []
      for (const raw of result.reports) {
        const report = parseReport(raw)
        if (!report) return null
        reports.push(report)
      }
      if (new Set(reports.map((report) => report.id)).size !== reports.length) return null
      return { ok: true, result: { operation: 'queue', reports } }
    }
    case 'resolve':
      return { ok: true, result: { operation: 'resolve' } }
    default:
      return null
  }
}
