import { describe, expect, it } from 'vitest'
import { ReportService, type Report } from './reportService'
import { handleReportHttp, type ReportHttpOptions } from './reportHttp'
import { createReportClient, createReportHttpTransport } from '../multiplayer/reportClient'
import type { ReportRequest } from '../multiplayer/reportProtocol'

const ORIGIN = 'https://synthetic.test'
const ENDPOINT = `${ORIGIN}/unused-report-adapter`
function setup(enabled = true) {
  let records: Report[] = []
  let actor: string | null = 'a'
  let reviewer = true
  let authCalls = 0
  const authority = {
    async participants(matchId: string) { return matchId.startsWith('match') ? ['a', 'b'] : ['outsider'] },
    async canReview(accountId: string) { return reviewer && accountId === 'mod' },
  }
  const service = new ReportService({
    async transact(apply) { const copy = structuredClone(records); const result = apply(copy); records = copy; return result },
  }, authority)
  const options: ReportHttpOptions = {
    enabled, expectedOrigin: ORIGIN, authority, service, now: () => 123,
    async authenticate() { authCalls++; return actor ? { accountId: actor } : null },
  }
  function send(body: unknown, headers: Record<string, string> = {}, method = 'POST') {
    return handleReportHttp(new Request(ENDPOINT, {
      method, headers: { origin: ORIGIN, 'content-type': 'application/json', ...headers },
      ...(method === 'POST' ? { body: JSON.stringify(body) } : {}),
    }), options)
  }
  function client() {
    return createReportClient(createReportHttpTransport({ origin: ORIGIN, endpoint: ENDPOINT,
      request: (url, init) => handleReportHttp(new Request(url, { ...init, headers: { ...init.headers, origin: ORIGIN } }), options),
    }))
  }
  return { send, client, records: () => records, setActor: (id: string | null) => { actor = id },
    revoke: () => { reviewer = false }, authCalls: () => authCalls }
}
const submit = { operation: 'submit', matchId: 'match-1', subjectId: 'b', kind: 'cheating', detail: 'Synthetic report' } satisfies ReportRequest

describe('disabled moderation HTTP boundary', () => {
  it('is off by default and never calls authentication or storage', async () => {
    const h = setup(false)
    const response = await h.send(submit)
    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ ok: false, error: 'disabled' })
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(h.authCalls()).toBe(0)
    expect(h.records()).toEqual([])
  })
  it('requires same-origin POST JSON and rejects spoofed identity or role fields', async () => {
    const h = setup()
    expect((await h.send(submit, { origin: 'https://untrusted.test' })).status).toBe(403)
    expect((await h.send(submit, { origin: 'null' })).status).toBe(403)
    expect((await h.send(submit, {}, 'GET')).status).toBe(405)
    expect((await h.send(submit, { 'content-type': 'text/plain' })).status).toBe(415)
    expect((await h.send({ ...submit, reporterId: 'mod' })).status).toBe(400)
    expect((await h.send({ operation: 'queue', role: 'admin' })).status).toBe(400)
    expect((await h.send({ ...submit, detail: 'x'.repeat(5000) })).status).toBe(413)
    expect(h.records()).toEqual([])
  })
  it('checks participant membership, deduplication, detail limits and daily quota', async () => {
    const h = setup()
    expect(await h.client().capabilities('match-1')).toEqual({ canReview: false, targets: ['b'] })
    expect(await h.client().capabilities('unknown')).toEqual({ canReview: false, targets: [] })
    h.setActor(null)
    expect((await h.send(submit)).status).toBe(401)
    h.setActor('outsider')
    expect((await h.send(submit)).status).toBe(404)
    h.setActor('a')
    expect((await h.send({ ...submit, subjectId: 'a' })).status).toBe(400)
    expect((await h.send({ ...submit, detail: 'x'.repeat(501) })).status).toBe(400)
    const first = await h.client().submit('match-1', 'b', 'cheating', 'Synthetic report')
    expect(await h.client().submit('match-1', 'b', 'other', 'Duplicate')).toBe(first)
    for (let i = 2; i <= 5; i++) await h.client().submit(`match-${i}`, 'b', 'other', '')
    await expect(h.client().submit('match-6', 'b', 'other', '')).rejects.toMatchObject({ code: 'rate_limited' })
    expect(h.records()).toHaveLength(5)
  })
  it('checks review permission on every operation, including after role revocation', async () => {
    const h = setup()
    const id = await h.client().submit('match-1', 'b', 'cheating', '<b>plain text</b>')
    await expect(h.client().queue()).rejects.toMatchObject({ code: 'forbidden' })
    await expect(h.client().resolve(id, 'dismissed')).rejects.toMatchObject({ code: 'forbidden' })
    h.setActor('mod')
    expect(await h.client().capabilities()).toEqual({ canReview: true, targets: [] })
    expect(await h.client().queue()).toEqual([{
      id, matchId: 'match-1', reporterId: 'a', subjectId: 'b', kind: 'cheating',
      detail: '<b>plain text</b>', createdAtMs: 123, status: 'pending',
    }])
    h.revoke()
    await expect(h.client().queue()).rejects.toMatchObject({ code: 'forbidden' })
    await expect(h.client().resolve(id, 'escalated')).rejects.toMatchObject({ code: 'forbidden' })
    expect(h.records()[0]?.status).toBe('pending')
  })
  it('resolves records only, rejects stale resolution and does not apply sanctions', async () => {
    const h = setup()
    const id = await h.client().submit('match-1', 'b', 'other', '')
    h.setActor('mod')
    await h.client().resolve(id, 'escalated')
    expect(h.records()[0]).toMatchObject({ status: 'reviewed', resolution: 'escalated' })
    expect(await h.client().queue()).toEqual([])
    await expect(h.client().resolve(id, 'dismissed')).rejects.toMatchObject({ code: 'conflict' })
    expect(h.records()[0]?.resolution).toBe('escalated')
  })
})
