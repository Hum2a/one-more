# Privacy-first diagnostics

Nothing leaves the device. There is no Cloudflare Analytics Engine ingest, no third-party SaaS, and no cookies.

## Opt-in

The Privacy checkbox on the home Save panel (`settings.telemetryOptIn`, save schema 3) is off by default. Until it is on, events are not persisted. A crash screen can still copy a debug bundle the user asked for.

## Event schema

Stored in `localStorage['one-more:telemetry']`, capped at 40 events and ~24 KB.

Each event has `schemaVersion`, `appVersion`, `contentVersion`, `contentHash`, `renderer` (`2d` | `3d`), `deviceClass` (`phone` | `tablet` | `desktop`), `name`, `seq`, and a small `payload`.

| `name` | Payload |
| --- | --- |
| `session_boot` | — |
| `battle_started` | `mode`, `difficulty` |
| `battle_finished` | `mode`, `difficulty`, `outcome`, optional `fpsBucket` |
| `error` | scrubbed `message`, truncated `stack` |

Emails and long digit runs are replaced with `[redacted]`. No wallet, save document, names, or raw user-agent.

## Debug bundle

**Copy debug bundle** (crash fallback and Privacy panel) writes JSON:

```json
{
  "format": "one-more.debug",
  "version": 1,
  "appVersion": "1.0.0",
  "contentVersion": "roster-1",
  "contentHash": "aaaaaaaa",
  "battle": { "seed": 42, "partyIds": [], "enemyIds": [], "difficulty": "normal", "steps": [], "stateHash": "…" }
}
```

Replay locally with the engine from #29: `createBattle` with that seed/party/enemies, then apply `steps` (same shape as the structured battle log). `stateHash` must match.

## Queries (local)

There is no hosted dashboard. On a machine that opted in:

```js
JSON.parse(localStorage.getItem('one-more:telemetry')).events
  .filter((e) => e.name === 'error')
```

Filter `battle_finished` by `payload.outcome` or `deviceClass` the same way.
