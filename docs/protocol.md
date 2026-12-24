# Multiplayer Protocol (`src/protocol/`)

Shared, zero-dependency contract imported by both the browser client and the Cloudflare Worker / Durable Object match server (`#100`, ADR `0003-multiplayer-architecture.md`).

- `PROTOCOL_VERSION`: `1`
- `MAX_MESSAGE_BYTES`: `16384` (16 KiB UTF-8)
- `CLOSE_CODE_VERSION_MISMATCH`: `4409`

## Client → Server messages

| `type` | Fields | Purpose |
| --- | --- | --- |
| `hello` | `protocolVersion`, `contentVersion`, `contentHash`, optional `lastStateVersion`, `resumeToken` | Handshake & reconnect |
| `action` | `clientActionId`, `expectedVersion`, `action` | Idempotent player intent |
| `resync` | `lastStateVersion` | Request latest redacted snapshot |
| `forfeit` | `clientActionId` | Explicit forfeit |
| `ping` | `sentAtMs` | Latency / liveness check |

## Server → Client messages

| `type` | Fields | Purpose |
| --- | --- | --- |
| `welcome` | `protocolVersion`, `contentVersion`, `contentHash`, `stateVersion`, `stateHash`, `snapshot`, optional `timerDeadlineMs` | Accepted handshake |
| `reject` | `code`, `reason`, optional expected versions | Rejected handshake (`4409`) |
| `events` | `stateVersion`, `stateHash`, `events`, `snapshot`, optional `timerDeadlineMs` | Accepted turn step |
| `snapshot` | `stateVersion`, `stateHash`, `snapshot`, optional `timerDeadlineMs` | Full redacted resync |
| `checkpoint` | `stateVersion`, `stateHash`, `actionCount` | Desync detection (`#29`) |
| `error` | `code`, `message`, optional `stateVersion` | Rejected action / rate limit |
| `pong` | `sentAtMs`, `serverTimeMs` | Latency reply |

## Compatibility rules

- `protocolVersion` must match exactly; otherwise server sends `reject` (`PROTOCOL_MISMATCH`) and closes `4409`.
- Both `contentVersion` and `contentHash` must match exactly; otherwise server sends `reject` (`CONTENT_MISMATCH`) and closes `4409`.
- Test vectors live in `src/protocol/vectors.json` (no assets).
