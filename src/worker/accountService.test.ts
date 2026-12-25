import { describe, expect, it } from 'vitest'
import { AccountService, MAX_ACCOUNT_SESSIONS, SESSION_TTL_MS, validateDisplayName, type AccountData, type AccountStore } from './accountService'

function fixture() {
  const data: AccountData = { accounts: [], sessions: [] }
  let time = 10
  let pending = Promise.resolve()
  const store: AccountStore = {
    transact(fn) {
      const result = pending.then(() => {
        const next = structuredClone(data)
        const response = fn(next)
        Object.assign(data, next)
        return response
      })
      pending = result.then(() => {}, () => {})
      return result
    },
  }
  const service = new AccountService(store, {
    async verify(proof) {
      return proof === 'verified' ? { issuer: 'test-issuer', subject: 'test-subject' } : null
    },
  }, () => time)
  return { data, service, advance: (ms: number) => { time += ms } }
}
describe('server-owned accounts and opaque sessions', () => {
  it('stores hashes instead of bearer values and enforces expiration', async () => {
    const { service, data, advance } = fixture()
    const guest = await service.createGuest('Player 1', 'Laptop')
    expect(data.sessions[0]?.digest).toMatch(/^[a-f0-9]{64}$/)
    expect(JSON.stringify(data)).not.toContain(guest.token)
    expect(await service.authenticate(guest.token)).toEqual({ accountId: guest.accountId, displayName: 'Player 1', guest: true })
    advance(SESSION_TTL_MS)
    await expect(service.authenticate(guest.token)).rejects.toThrow('Invalid session')
  })
  it('preserves the id on upgrade and revokes the pre-upgrade credential', async () => {
    const { service } = fixture()
    const guest = await service.createGuest('Player 1', 'Laptop')
    await expect(service.upgrade(guest.token, { issuer: 'test-issuer', subject: 'test-subject' }, 'Laptop')).rejects.toThrow('Invalid identity proof')
    const upgrade = await service.upgrade(guest.token, 'verified', 'Laptop')
    expect(upgrade.accountId).toBe(guest.accountId)
    expect(upgrade.token).not.toBe(guest.token)
    await expect(service.authenticate(guest.token)).rejects.toThrow('Invalid session')
    expect(await service.authenticate(upgrade.token)).toMatchObject({ guest: false })
    const newDevice = await service.signIn('verified', 'Phone')
    expect(newDevice.accountId).toBe(guest.accountId)
  })
  it('prevents identity collision across concurrent upgrades', async () => {
    const { service, data } = fixture()
    const first = await service.createGuest('Player 1', 'Laptop')
    const second = await service.createGuest('Player 2', 'Laptop')
    const results = await Promise.allSettled([
      service.upgrade(first.token, 'verified', 'Laptop'),
      service.upgrade(second.token, 'verified', 'Phone'),
    ])
    expect(results.filter((item) => item.status === 'fulfilled')).toHaveLength(1)
    expect(data.accounts.filter((item) => item.identity)).toHaveLength(1)
  })
  it('bounds devices, exports no bearer digests, and prevents cross-account revocation', async () => {
    const { service, data, advance } = fixture()
    const first = await service.createGuest('Player 1', 'Laptop')
    const second = await service.createGuest('Player 2', 'Phone')
    const upgraded = await service.upgrade(first.token, 'verified', 'Laptop')
    let latest = upgraded
    for (let i = 0; i < MAX_ACCOUNT_SESSIONS; i++) {
      advance(1)
      latest = await service.signIn('verified', 'Phone')
    }
    expect(data.sessions.filter((item) => item.accountId === first.accountId)).toHaveLength(MAX_ACCOUNT_SESSIONS)
    await expect(service.authenticate(upgraded.token)).rejects.toThrow('Invalid session')
    const exported = await service.exportAccount(latest.token)
    expect(exported.devices).toHaveLength(MAX_ACCOUNT_SESSIONS)
    expect(JSON.stringify(exported)).not.toContain(data.sessions[0]?.digest)
    await service.revoke(latest.token, true)
    await expect(service.authenticate(latest.token)).rejects.toThrow('Invalid session')
    expect(await service.authenticate(second.token)).toMatchObject({ accountId: second.accountId })
  })
  it('deletes only the authorized identity and rejects old sessions', async () => {
    const { service, data } = fixture()
    const a = await service.createGuest('First', 'Laptop')
    const b = await service.createGuest('Second', 'Phone')
    await service.rename(a.token, 'Different')
    expect(await service.authenticate(a.token)).toMatchObject({ displayName: 'Different' })
    await service.deleteAccountIdentity(a.token)
    expect(data.accounts.map((item) => item.id)).toEqual([b.accountId])
    expect(data.sessions.map((item) => item.accountId)).toEqual([b.accountId])
    await expect(service.authenticate(a.token)).rejects.toThrow('Invalid session')
    expect(await service.authenticate(b.token)).toMatchObject({ accountId: b.accountId })
  })
  it('rejects malformed session and reserved display names', async () => {
    const { service } = fixture()
    for (const input of ['Admin', 'SUPPORT-1', 'One More', '<script>', '😀', 'ab', 'a'.repeat(25)]) {
      expect(() => validateDisplayName(input)).toThrow()
    }
    await expect(service.authenticate('not-a-token')).rejects.toThrow('Invalid session')
  })
})
