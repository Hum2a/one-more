# Multiplayer Security & Threat Model (`docs/security.md`)

Covers `#110` (`[MP 13]`), aligned with `docs/adr/0003-multiplayer-architecture.md` and `src/protocol/`.

## 1. Core assumption

**The browser client is completely untrusted.** Any player can inspect WebSocket frames, replay messages, modify JS, or craft arbitrary JSON payloads.

## 2. Trust boundaries

- **Client → Worker / MatchRoom DO:** untrusted intents only (`hello`, `action`, `resync`, `forfeit`, `ping`). Never accept client-computed HP, damage, RNG seeds, or win states.
- **MatchRoom DO → Client:** strictly redacted per-viewer projections (`redactHotseatFor`). Never emit `rngState`, live `replaySeed`, or opponent raw `affinities`.
- **DO → D1:** authoritative match summaries & archived replays written only by the server using idempotent `matchId` keys.

## 3. Threats & mitigations

| Threat | Mitigation | Implemented / Planned |
| --- | --- | --- |
| Tampered action fields (`hp: 999999`) | Strict allow-list validation via `parseClientMessage` / `validateAction` | Implemented (`src/protocol/messages.ts`, tested in `src/worker/security.test.ts`) |
| Out-of-turn / stale command injection | Server checks `player === activePlayer` and `expectedVersion === stateVersion` | Implemented (`src/worker/matchRoomCore.ts`) |
| Double-casting via retry | Idempotent `clientActionId` deduplication ring buffer | Implemented (`src/worker/matchRoomCore.ts`) |
| Hidden information leaks (affinities / RNG) | `redactHotseatFor` + automated `findHiddenDataLeaks` audit | Implemented (`src/worker/rateLimit.ts`, `src/worker/security.test.ts`) |
| Message flood / DoS | 16 KiB frame cap + per-socket token-bucket limiter (5 msg/s, burst 10) | Implemented (`src/worker/rateLimit.ts`, `src/protocol/messages.ts`) |
| Desync between client & server | Periodic `checkpoint` hash frame; client auto-sends `resync` on mismatch | Implemented (`src/multiplayer/client.ts`) |
| Version/content drift mid-match | Exact `protocolVersion`, `contentVersion`, `contentHash` handshake (`4409`) | Implemented (`src/protocol/messages.ts`) |
| Bot account / queue spam | Cloudflare Turnstile on signup & queue entry | Planned (`#103`, `#107`) |
| Win-trading / collusion / harassment | D1 report table, moderation queue, replay audit | Planned (`#103`, `#108`, `#110` follow-up) |

## 4. Security review checklist (before enabling `multiplayer` in production)

- [ ] Signed short-lived WebSocket match tickets issued after auth (`#103`).
- [ ] Turnstile verified server-side on account creation and queue entry (`#107`).
- [ ] Rate limiter wired into the DO Hibernation `webSocketMessage` handler (`#104`).
- [ ] Replay audit job flags impossible hashes or anomalous forfeit rates on ranked matches (`#108`).
- [ ] Report / moderation D1 table created with retention policy and owner-only review access.

## 5. Disabled reporting interface

The standalone participant-report and moderator-review panels plus an injected JSON HTTP boundary are documented in [moderation-reporting.md](moderation-reporting.md). Production routes and enablement remain absent; real authentication, transactional durable storage, operator access and retention must be approved and integrated before operational use.
