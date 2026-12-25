/** Moderation report domain (#110). Requires authenticated account principal
 * and a server-owned participant lookup; no direct public or admin endpoint. */
export type ReportKind = 'cheating' | 'collusion' | 'harassment' | 'other'
export interface Report {
  id: string
  matchId: string
  reporterId: string
  subjectId: string
  kind: ReportKind
  detail: string
  createdAtMs: number
  status: 'pending' | 'reviewed'
  resolution?: 'dismissed' | 'escalated'
}
export interface ReportAuthority {
  /** Verify both actors belong to this actual server match. */
  participants(matchId: string): Promise<string[]>
  canReview(accountId: string): Promise<boolean>
}
export interface ReportStore { transact<T>(apply: (reports: Report[]) => T): Promise<T> }
const DAY_MS = 86_400_000
const MAX_DAILY_REPORTS = 5
export class ReportService {
  private readonly store: ReportStore
  private readonly authority: ReportAuthority
  constructor(store: ReportStore, authority: ReportAuthority) { this.store = store; this.authority = authority }
  async report(actor: string, subject: string, matchId: string, kind: ReportKind, detail: unknown, nowMs: number): Promise<string> {
    if (actor === subject || !['cheating', 'collusion', 'harassment', 'other'].includes(kind) ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(matchId) || typeof detail !== 'string' || detail.length > 500 || Array.from(detail).some((ch) => ch.charCodeAt(0) < 32 && !['\n', '\r', '\t'].includes(ch))) throw new Error('Invalid report')
    const players = await this.authority.participants(matchId)
    if (!players.includes(actor) || !players.includes(subject)) throw new Error('Match unavailable')
    return this.store.transact((reports) => {
      const duplicate = reports.find((r) => r.reporterId === actor && r.matchId === matchId && r.subjectId === subject)
      if (duplicate) return duplicate.id
      if (reports.filter((r) => r.reporterId === actor && r.createdAtMs + DAY_MS > nowMs).length >= MAX_DAILY_REPORTS) throw new Error('Report limit reached')
      const id = crypto.randomUUID()
      reports.push({ id, matchId, reporterId: actor, subjectId: subject, kind, detail: detail.trim(), createdAtMs: nowMs, status: 'pending' })
      return id
    })
  }
  async reviewQueue(actor: string): Promise<Report[]> {
    if (!await this.authority.canReview(actor)) throw new Error('Forbidden')
    return this.store.transact((reports) => structuredClone(reports.filter((r) => r.status === 'pending').sort((a, b) => a.createdAtMs - b.createdAtMs).slice(0, 100)))
  }
  async resolve(actor: string, id: string, resolution: 'dismissed' | 'escalated'): Promise<boolean> {
    if (!await this.authority.canReview(actor) || !['dismissed', 'escalated'].includes(resolution)) throw new Error('Forbidden')
    return this.store.transact((reports) => {
      const report = reports.find((r) => r.id === id && r.status === 'pending')
      if (!report) return false
      report.status = 'reviewed'
      report.resolution = resolution
      return true
    })
  }
  /** Call only within approved account data deletion cascade. No sanction is
   * applied by this module; moderation decisions remain separately reviewed. */
  async deleteAccount(actor: string): Promise<void> {
    await this.store.transact((reports) => {
      for (let i = reports.length - 1; i >= 0; i--) {
        if (reports[i]!.reporterId === actor || reports[i]!.subjectId === actor) reports.splice(i, 1)
      }
    })
  }
}
