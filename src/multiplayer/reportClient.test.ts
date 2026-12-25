import { describe, expect, it, vi } from 'vitest'
import { createReportClient, createReportHttpTransport } from './reportClient'
import { parseReportReply, parseReportRequest } from './reportProtocol'
describe('report client explicit transport', () => {
  it('does not send unknown principal fields and validates response operations', async () => {
    expect(parseReportRequest({ operation: 'submit', matchId: 'match', subjectId: 'b', kind: 'other', detail: '', actor: 'admin' })).toBeNull()
    const transport = vi.fn(async () => new Response(JSON.stringify({ ok: true, result: { operation: 'resolve' } })))
    await expect(createReportClient(transport).queue()).rejects.toMatchObject({ code: 'server_error' })
    expect(transport).toHaveBeenCalledWith({ operation: 'queue' }, undefined)
    expect(parseReportReply({ ok: true, result: { operation: 'queue', reports: [{}] } })).toBeNull()
  })
  it('rejects wrong origin and forwards only explicit same-origin request settings', async () => {
    const request = vi.fn(async () => new Response(JSON.stringify({ ok: true, result: {
      operation: 'capabilities', capabilities: { canReview: false, targets: [] },
    } })))
    expect(() => createReportHttpTransport({ origin: 'https://example.test', endpoint: 'https://other.test/report', request })).toThrow('Invalid report endpoint')
    const controller = new AbortController()
    const client = createReportClient(createReportHttpTransport({ origin: 'https://example.test', endpoint: '/synthetic', request }))
    expect(await client.capabilities('match', controller.signal)).toEqual({ canReview: false, targets: [] })
    expect(request).toHaveBeenCalledWith('https://example.test/synthetic', expect.objectContaining({
      method: 'POST', credentials: 'same-origin', redirect: 'error', cache: 'no-store', signal: controller.signal,
      body: JSON.stringify({ operation: 'capabilities', matchId: 'match' }),
    }))
  })
  it('normalizes hostile or invalid responses without echoing arbitrary text', async () => {
    const api = createReportClient(async () => new Response(JSON.stringify({ ok: false, error: 'raw private error' }), { status: 500 }))
    await expect(api.queue()).rejects.toMatchObject({ code: 'server_error', message: 'Report request failed' })
    const notOk = createReportClient(async () => new Response(JSON.stringify({ ok: true, result: { operation: 'resolve' } }), { status: 403 }))
    await expect(notOk.resolve('id', 'dismissed')).rejects.toMatchObject({ code: 'server_error' })
  })
})
