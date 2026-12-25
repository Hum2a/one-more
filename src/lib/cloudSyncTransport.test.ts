import { describe, expect, it, vi } from 'vitest'
import { createCookieCloudSyncTransport } from './cloudSyncTransport'
import { projectSyncSave } from './cloudSync'
import { freshDocument } from './save'

describe('explicit cookie-only sync transport', () => {
  it('rejects external endpoints and passes only session precondition, no bearer token', async () => {
    const requests: { url: string; init?: RequestInit }[] = []
    const payload = projectSyncSave(freshDocument())
    const fetcher = (async (url: string, init?: RequestInit) => { requests.push({ url, init }); return new Response(JSON.stringify(url.endsWith('/session') ? { accountId: 'a', displayName: 'Synthetic', guest: false, token: 'not consumed' } : { status: 'saved', row: { revision: 1, document: payload } }), { headers: { 'Content-Type': 'application/json' } }) }) as typeof fetch
    const config = { origin: 'https://example.invalid', sessionPath: '/session', syncPath: '/sync', fetcher }
    expect(() => createCookieCloudSyncTransport({ ...config, syncPath: '//untrusted.invalid/sync' })).toThrow(/Same-origin/)
    const transport = createCookieCloudSyncTransport(config); const signal = new AbortController().signal
    expect(await transport.getSession(signal)).toEqual({ accountId: 'a', displayName: 'Synthetic', guest: false })
    expect((await transport.sync({ baseline: null, local: payload }, 'a', signal)).status).toBe('saved')
    expect(requests[1].init?.credentials).toBe('same-origin'); expect(requests[1].init?.redirect).toBe('error')
    expect(JSON.stringify(requests[1])).not.toMatch(/bearer|authorization|token/i)
    expect(JSON.parse(String(requests[1].init?.body)).expectedAccountId).toBe('a')
  })
  it('rejects configuration that differs from actual browser origin', () => {
    vi.stubGlobal('location', { origin: 'https://other.invalid' })
    try { expect(() => createCookieCloudSyncTransport({ origin: 'https://example.invalid', sessionPath: '/session', syncPath: '/sync' })).toThrow(/current browser origin/) }
    finally { vi.unstubAllGlobals() }
  })
  it('fails closed on malformed cloud data', async () => {
    const transport = createCookieCloudSyncTransport({ origin: 'https://example.invalid', sessionPath: '/session', syncPath: '/sync', fetcher: (async () => new Response(JSON.stringify({ status: 'saved', row: { revision: 1, document: { asset: 'unexpected' } } }))) as typeof fetch })
    await expect(transport.sync({ baseline: null, local: projectSyncSave(freshDocument()) }, 'a', new AbortController().signal)).rejects.toThrow(/Invalid cloud/)
  })
})
