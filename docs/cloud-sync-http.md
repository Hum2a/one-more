# Disabled multiplayer cloud-save HTTP integration

The request adapter in `src/worker/cloudSyncGateway.ts` composes the existing cloud-save compare-and-swap service with a trusted session authenticator. It defaults off; shipping this code does not create an account, session, store, binding, route or new provider credential.

- GET `/api/multiplayer/session`: verified cookie principal only. Returns `{accountId, displayName, guest}`; missing/expired/revoked sessions 401.
- POST `/api/multiplayer/cloud-save`: JSON `{expectedAccountId, baseline, local, resolution?}`, exact same-origin HTTPS, full (not guest) account. `expectedAccountId` is an anti-race precondition only. Authority is the account from trusted session verification, and revalidated after streaming. Mismatch returns 409 with generic error, never another account's data. Requests cap at 128 KiB while streaming, before parse. Valid service outcomes including conflict/stale/account-deleted are JSON; no-cache, no CORS, no session digests in response.
- AccountService from the account-core PR implements the structural `authenticate(token)` contract. The eventual auth handler must set a `__Host-one-more-session` Secure HttpOnly SameSite cookie, Path=/, no Domain. Only one matching cookie is accepted. Never store bearer tokens in the browser save document.
- The injected `CloudSaveStore.compareAndSwapActiveAccount` must transactionally verify account existence and compare revision; deletion must cascade from the account authority. No in-memory store is shipped as production storage.
- Actual client endpoint URLs can be passed to the injected client adapter from the companion QoL PR. Do not configure it until deployed route, auth proof, CSRF/abuse limits, persistence adapter and explicit owner rollout are verified.

Tests exercise the actual cloud-save service with synthetic accounts and expiry/revocation/guest/cross-origin/oversize/switch checks. This is not a configured authentication provider, durable database migration, or authorization to activate real sync.
