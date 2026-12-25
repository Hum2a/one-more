/**
 * Account/session domain for #103. Never expose this service directly as an
 * HTTP handler: account operations require an authenticated server adapter,
 * rate limits, and a verified identity provider. Store transactions must be
 * atomic and serializable; token plaintext is never persisted.
 */
export interface Account {
  id: string
  displayName: string
  createdAtMs: number
  identity?: { issuer: string; subject: string }
}
export interface Session {
  digest: string
  accountId: string
  createdAtMs: number
  expiresAtMs: number
  device: string
}
export interface AccountData {
  accounts: Account[]
  sessions: Session[]
}
/** Implement with server-owned durable persistence, not client storage. */
export interface AccountStore {
  transact<T>(fn: (data: AccountData) => T): Promise<T>
}
export interface AccountIdentityVerifier {
  /** Only return a principal from a verified, replay-protected proof. */
  verify(proof: unknown): Promise<{ issuer: string; subject: string } | null>
}
export interface SessionGrant {
  accountId: string
  token: string
  expiresAtMs: number
}
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const MAX_ACCOUNT_SESSIONS = 8

const reserved = /^(admin(?:istrator)?|moderator|staff|system|support|official|owner|one[ _-]*more)(?:$|[ _-]|[0-9])/i
export function validateDisplayName(input: unknown): string {
  if (typeof input !== 'string') throw new Error('Invalid display name')
  const name = input.trim().replace(/ +/g, ' ')
  if (!/^[A-Za-z0-9][A-Za-z0-9 _-]{2,23}$/.test(name) || reserved.test(name)) {
    throw new Error('Invalid or reserved display name')
  }
  return name
}
const digestToken = async (token: string): Promise<string> =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))),
    (byte) => byte.toString(16).padStart(2, '0')).join('')
function newToken(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
function requireToken(token: unknown): asserts token is string {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new Error('Invalid session')
}
function currentAccount(data: AccountData, digest: string, now: number): Account {
  const session = data.sessions.find((item) => item.digest === digest && item.expiresAtMs > now)
  const account = session && data.accounts.find((item) => item.id === session.accountId)
  if (!account) throw new Error('Invalid session')
  return account
}
function cleanDevice(input: unknown): string {
  return typeof input === 'string' && /^[A-Za-z0-9 ._-]{1,48}$/.test(input) ? input : 'Unknown device'
}
function addSession(data: AccountData, session: Session, now: number): void {
  data.sessions = data.sessions.filter((item) => item.expiresAtMs > now)
  const existing = data.sessions.filter((item) => item.accountId === session.accountId)
    .sort((a, b) => a.createdAtMs - b.createdAtMs)
  const excess = new Set(existing.slice(0, Math.max(0, existing.length - MAX_ACCOUNT_SESSIONS + 1)).map((item) => item.digest))
  data.sessions = data.sessions.filter((item) => !excess.has(item.digest))
  data.sessions.push(session)
}

export class AccountService {
  private readonly store: AccountStore
  private readonly verifier: AccountIdentityVerifier
  private readonly now: () => number
  constructor(store: AccountStore, verifier: AccountIdentityVerifier, now: () => number = Date.now) {
    this.store = store
    this.verifier = verifier
    this.now = now
  }

  async createGuest(displayName: unknown, device: unknown): Promise<SessionGrant> {
    const name = validateDisplayName(displayName)
    const id = crypto.randomUUID()
    const token = newToken()
    const digest = await digestToken(token)
    const now = this.now()
    const expiresAtMs = now + SESSION_TTL_MS
    await this.store.transact((data) => {
      data.accounts.push({ id, displayName: name, createdAtMs: now })
      addSession(data, { digest, accountId: id, createdAtMs: now, expiresAtMs, device: cleanDevice(device) }, now)
    })
    return { accountId: id, token, expiresAtMs }
  }

  async authenticate(token: unknown): Promise<{ accountId: string; displayName: string; guest: boolean }> {
    requireToken(token)
    const digest = await digestToken(token)
    return this.store.transact((data) => {
      const account = currentAccount(data, digest, this.now())
      return { accountId: account.id, displayName: account.displayName, guest: !account.identity }
    })
  }

  async upgrade(token: unknown, proof: unknown, device: unknown): Promise<SessionGrant> {
    requireToken(token)
    const oldDigest = await digestToken(token)
    // A caller cannot assert its own identity; the trusted verifier validates
    // audience, issuer, nonce, expiry and one-time use of the proof.
    const identity = await this.verifier.verify(proof)
    if (!identity || !identity.issuer || !identity.subject || identity.issuer.length > 512 || identity.subject.length > 512) throw new Error('Invalid identity proof')
    const nextToken = newToken()
    const digest = await digestToken(nextToken)
    const now = this.now()
    const expiresAtMs = now + SESSION_TTL_MS
    return this.store.transact((data) => {
      const account = currentAccount(data, oldDigest, now)
      if (account.identity || data.accounts.some((item) => item.identity?.issuer === identity.issuer && item.identity?.subject === identity.subject)) throw new Error('Identity already linked')
      account.identity = { ...identity }
      // Preserve stable id/progress, but rotate every pre-upgrade session.
      data.sessions = data.sessions.filter((item) => item.accountId !== account.id)
      addSession(data, { digest, accountId: account.id, createdAtMs: now, expiresAtMs, device: cleanDevice(device) }, now)
      return { accountId: account.id, token: nextToken, expiresAtMs }
    })
  }

  async signIn(proof: unknown, device: unknown): Promise<SessionGrant> {
    const identity = await this.verifier.verify(proof)
    if (!identity) throw new Error('Invalid identity proof')
    const token = newToken()
    const digest = await digestToken(token)
    const now = this.now()
    const expiresAtMs = now + SESSION_TTL_MS
    return this.store.transact((data) => {
      const account = data.accounts.find((item) => item.identity?.issuer === identity.issuer && item.identity?.subject === identity.subject)
      if (!account) throw new Error('Account not found')
      addSession(data, { digest, accountId: account.id, createdAtMs: now, expiresAtMs, device: cleanDevice(device) }, now)
      return { accountId: account.id, token, expiresAtMs }
    })
  }

  async rename(token: unknown, displayName: unknown): Promise<void> {
    requireToken(token)
    const name = validateDisplayName(displayName)
    const digest = await digestToken(token)
    await this.store.transact((data) => { currentAccount(data, digest, this.now()).displayName = name })
  }

  async revoke(token: unknown, all = false): Promise<void> {
    requireToken(token)
    const digest = await digestToken(token)
    await this.store.transact((data) => {
      const account = currentAccount(data, digest, this.now())
      data.sessions = data.sessions.filter((item) => all ? item.accountId !== account.id : item.digest !== digest)
    })
  }

  async exportAccount(token: unknown): Promise<{ account: Account; devices: Omit<Session, 'digest' | 'accountId'>[] }> {
    requireToken(token)
    const digest = await digestToken(token)
    return this.store.transact((data) => {
      const account = currentAccount(data, digest, this.now())
      return {
        account: structuredClone(account),
        devices: data.sessions.filter((item) => item.accountId === account.id && item.expiresAtMs > this.now())
          .map(({ device, createdAtMs, expiresAtMs }) => ({ device, createdAtMs, expiresAtMs })),
      }
    })
  }

  /** Removes identity/profile/session records only; dependent domain data
   * requires coordinated cascade before this is exposed as account deletion. */
  async deleteAccountIdentity(token: unknown): Promise<void> {
    requireToken(token)
    const digest = await digestToken(token)
    await this.store.transact((data) => {
      const account = currentAccount(data, digest, this.now())
      data.sessions = data.sessions.filter((item) => item.accountId !== account.id)
      data.accounts = data.accounts.filter((item) => item.id !== account.id)
    })
  }
}
