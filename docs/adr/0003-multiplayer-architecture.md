# ADR 0003 — Multiplayer architecture: authoritative Durable Object server, WebSocket transport, and versioned protocol

## Status

Proposed (unblocks `#100`, `#101`, `#104`; follows ADR 0002's single-production-Worker policy and feature flag `multiplayer` defaulting to `false`).

## Context

`one-more` already runs on a pure, framework-free, deterministic battle engine (`src/engine/` — extracted in `#28`) with serialisable state and golden-seed tests (`src/engine/serialize.ts`, `src/engine/golden/`, `#29`), plus content stamping via `CONTENT_VERSION` (`sim-2`) and `CONTENT_HASH` (FNV-1a over canonical `content/*.json`, documented in `docs/content.md`).

Before writing any network code (`#100`–`#112`), we must settle:

1. Topology (peer-to-peer/lockstep vs authoritative server).
2. Authority boundary and hidden-information redaction.
3. Turn arbitration (alternating vs simultaneous commands).
4. Transport, protocol versioning, and content-version handshake.
5. Reconnection model and persistence (Durable Object storage vs D1).
6. Cost, scale limits, risks, and mitigations.

## Decision

### 1. Topology: Authoritative server on Cloudflare Durable Objects

**Chosen:** Authoritative `src/engine/` running inside a single **Cloudflare Durable Object (`MatchRoom`)** per active match, hosted on the existing Cloudflare Worker deployment.

| Option | Pros | Cons | Verdict |
| --- | --- | --- | --- |
| Peer-to-peer / lockstep | Zero server CPU per turn | Exposes hidden state (opponent affinities, queued commands, RNG seed); NAT traversal/TURN cost; trivial cheating in ranked; poor mobile reconnect | **Rejected** |
| Stateless Worker + D1 per action | Simple HTTP requests | High D1 write latency per turn; race conditions on simultaneous turns; awkward push notifications / timers | **Rejected** |
| **Authoritative Durable Object + WebSocket (Hibernation API)** | Single-threaded serialised turn execution; native WebSocket hibernation keeps idle matches nearly free; reuses `src/engine/` directly in TypeScript; zero extra cloud vendor | DO cold-start latency on first wake; free/paid plan quotas require monitoring | **Accepted** |

```mermaid
flowchart LR
  P1["Player 1 Client (Browser / PWA)"] <-->|"WSS JSON frames"| DO["MatchRoom Durable Object"]
  P2["Player 2 Client (Browser / PWA)"] <-->|"WSS JSON frames"| DO
  SPEC["Spectator (read-only, delayed)"] <--|"WSS redacted stream"| DO
  DO -->|"runs pure engine"| ENG["src/engine/ (deterministic, seeded RNG)"]
  DO -->|"checkpoints + turn log"| DOS["DO Storage (SQLite / KV)"]
  DO -.->|"final match summary + replay"| D1["D1 (rankings, history, replays)"]
```

### 2. Authority boundary & hidden information

- **Server is authoritative for:**
  - All rules, turn order, `One More` chains, `Baton Pass` stacks, `All-Out Attack`, `Hold Up`, HP/SP, ailments, buffs, passives, and win/loss conditions (`src/engine/`).
  - RNG state (`src/engine/rng.ts`) — the seed and PRNG cursor are **never** sent to clients while a match is live.
  - Turn timers and alarm-driven timeouts/forfeits (`state.storage.setAlarm`).
- **Per-player projection (redaction):** before sending any state snapshot or event, the DO projects the authoritative state through a `redactFor(viewer)` function:
  - Opponent's **unrevealed affinities** stay `unknown` until revealed by a hit/scan.
  - Opponent's **queued/hidden command** (in simultaneous windows, if enabled) is never transmitted until resolution.
  - Opponent's **reserved Persona stock** is hidden until switched in (per `docs/design/pvp.md`).
  - **RNG seed / internal cursor** is omitted during live play and emitted only in finished replay exports (`#102`, `#111`).
- **Clients send intents only** (`{ type: "action", seq, action }`), never resulting HP, damage, or state deltas.

### 3. Turn arbitration

- Each `MatchRoom` DO processes one WebSocket message at a time on a monotonic `stateVersion` (integer counter incremented on every accepted engine step).
- **Alternating turns:** only the active player's `action` matching the expected `stateVersion` is accepted; out-of-turn or stale actions receive an `error` frame (`NOT_YOUR_TURN` / `STALE_VERSION`) plus the latest redacted snapshot.
- **Simultaneous windows (if enabled in `docs/design/pvp.md`):** the DO stores each player's locked intent in DO storage without broadcasting either choice, then resolves both deterministically once both intents arrive or the timer alarm fires.
- All accepted actions are idempotent by `(playerId, clientActionId)` so retries after a flaky mobile connection never double-cast a skill.

### 4. Transport, protocol versioning, and content handshake

- **Transport:** WebSocket over TLS using **Cloudflare Durable Objects WebSocket Hibernation API** (`ctx.acceptWebSocket`), keeping memory unloaded between turns while preserving open sockets.
- **Framing:** UTF-8 JSON with strict schema validation (`#100` shared protocol package). Maximum inbound message size: `16 KiB`.
- **Handshake:**
  1. Client opens WSS with a short-lived signed match ticket.
  2. Client sends `hello`: `{ protocolVersion: 1, contentVersion: CONTENT_VERSION, contentHash: CONTENT_HASH }`.
  3. Server compares `protocolVersion` (exact major match) and `contentHash` (exact match with `src/game/registry.ts`).
  4. On mismatch, server replies with `reject` (`PROTOCOL_MISMATCH` or `CONTENT_MISMATCH`) and closes with code `4409`; client prompts refresh instead of silently desyncing.

```mermaid
sequenceDiagram
  participant C as Client
  participant DO as MatchRoom DO
  C->>DO: WSS connect (signed ticket)
  C->>DO: hello {protocolVersion, contentVersion, contentHash}
  alt Version & hash match
    DO-->>C: welcome {stateVersion, redactedSnapshot, timerDeadline}
    C->>DO: action {clientActionId, expectedVersion, payload}
    DO->>DO: validate + step src/engine/ + persist
    DO-->>C: events {stateVersion, redactedEvents, redactedSnapshot}
  else Mismatch
    DO-->>C: reject {code: CONTENT_MISMATCH | PROTOCOL_MISMATCH}
    DO-xC: close 4409
  end
```

### 5. Determinism, reconnection, and persistence

- **Determinism contract (`#29`):** Every match is uniquely reproducible from `(initialConfig, seed, contentHash, orderedActionLog[])`. Golden-seed tests in `src/engine/golden/` guarantee that upgrading engine code without bumping `CONTENT_VERSION` cannot silently diverge.
- **Reconnection:** Clients persist `{ matchId, resumeToken, lastStateVersion }` locally. On reconnect, the client sends `hello` with `lastStateVersion`; the DO sends missing events if within the recent buffer or a full `redactedSnapshot` otherwise. Unhandled disconnects pause or run a grace alarm (`#109`).
- **Storage split:**
  - **DO Storage (hot, per match):** authoritative serialised state snapshot, ordered action log, active timers, and player intents. Retained briefly after match end (e.g. 24 h) for dispute/replay export, then purged.
  - **D1 (warm/cold, global):** match summaries, player profiles, ratings/seasons (`#108`), reports (`#110`), and archived compressed replay records (`#102`, `#111`).

### 6. Cost & scale estimates (order of magnitude)

Assumptions for a typical PvP match: ~25–40 turns, ~2–4 WebSocket frames/turn, ~5–15 minutes wall time, Hibernation API enabled.

- **WebSocket messages:** ~150–300 inbound/outbound frames per match. Under Cloudflare DO billing (inbound messages billed at 20:1 ratio with hibernated websockets), **10,000 matches/month** is well under typical small-indie free/baseline allowances (a few cents to low single-digit USD on Workers Paid).
- **DO compute:** Engine step is pure JS (< 1 ms CPU/turn). Total CPU per match ≈ 30–50 ms.
- **Storage:** Compact action log + snapshot ≈ 10–30 KiB per active match in DO storage; archived replay ≈ 2–6 KiB gzipped in D1/R2.
- **Flag & rollout:** Stays behind `multiplayer` runtime flag (`false` by default, ADR 0002).

## Open risks & mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| DO cold start / wake latency after hibernation | Occasional 100–400 ms pause on first action after idle | Send optimistic "command locked" indicator; keep snapshot compact (< 30 KiB) |
| Engine drift across deploys mid-match | Desync or replay mismatch | Pin `contentVersion` + `contentHash` on `hello`; store `contentHash` on match record and refuse mismatched clients cleanly (`4409`) |
| DO storage / message spam abuse | Cost spike or room DoS | Enforce 16 KiB payload cap, per-socket rate limit (e.g. 5 msg/s burst), and strict ticket auth (`#110`) |
| D1 write contention at match end | Dropped history/rating write | Retry from DO alarm with idempotent `matchId` primary key; never block live match completion on D1 |
| Single-region DO routing | Slightly higher RTT for cross-continent players | Turn-based game tolerates 150–300 ms RTT well; use `locationHint` near the first player for latency balance |

## Consequences & follow-up updates

- **Unblocks `#100` (`[MP 03]`):** shared protocol package can define `hello`, `welcome`, `reject`, `action`, `events`, `snapshot`, and `error` schemas directly from this ADR.
- **Unblocks `#101` (`[MP 04]`):** local hot-seat can run the same `src/engine/` + `redactFor(viewer)` projection locally with zero network dependency.
- **Unblocks `#104` (`[MP 07]`):** DO `MatchRoom` implements the Hibernation API + alarm timers + D1 flush described above.
- **Informs `#109` / `#110`:** reconnect window, grace alarms, `clientActionId` idempotency, and message size/rate caps are established here.
