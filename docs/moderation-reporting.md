# Disabled moderation reporting integration (#110)

This standalone code is stacked on the authenticated report domain from #195. The application and Production Worker do **not** import, mount, or route it. There is no new production endpoint, provider configuration, D1 provisioning, sanction, ban, appeal operation, message, or external contact. The browser test fixture under `scripts/fixtures/` uses synthetic principals and a local in-memory report store in an isolated Vite-only HTTP test server, with real browser origin headers; it is not a shipping entry.

## Host contract

An approved authenticated host must explicitly inject a session-scoped `ReportClient` and stable session key into `ParticipantReportPanel` and the `ModerationReviewPanel`, and pass `enabled={true}`. Both default to unavailable and render no controls without all three. The match ID comes from the server match context. Existing authorized participant display labels are optional; the server returns eligible target IDs and never the private match roster to outsiders. Auth/session changes must replace the client and session key so the old private view and async callbacks are discarded. Labels are not authorization. No query flag, browser-stored identity, or demo principal grants access.

`createReportHttpTransport` takes an exact injected same-origin endpoint and request function. It does not use global fetch, discover URLs, attach tokens, or auto-retry a submission. The browser host may supply its existing authenticated request function after the owner approves real authentication. It sets same-origin credentials, no-store and redirect:error. All inputs and responses are checked against the typed contract.

The owner-approved server integration may mount `handleReportHttp` only after real authentication exists. Construct it with an explicit enable flag, exact origin, an authentication function that verifies each session/revocation, the authoritative match/role lookup, the same `ReportService` backed by approved durable transactional storage, and a server clock. Origin-less/cross-origin requests fail closed; JSON POST only, max 4096 bytes. Never trust principal, role, timestamp, or roster fields from the client. The boundary requires authentication on every operation and the domain separately validates participant membership, reviewer authority and resolution state.

## Request/response contract

No route is registered. A single host-chosen same-origin JSON POST endpoint accepts one exact operation object:

- `{operation:'capabilities',matchId?:string}` — authenticated role and eligible opponent IDs if caller belongs to the match.
- `{operation:'submit',matchId,subjectId,kind,detail}` — reporter/time derived by server. Kinds: cheating, collusion, harassment, other. Detail 0–500 characters, no control characters except newline/tab. The domain enforces 5 reports/day and one report per reporter/match/subject.
- `{operation:'queue'}` — authenticated moderator-only pending list, oldest first, cap 100.
- `{operation:'resolve',reportId,resolution:'dismissed'|'escalated'}` — moderator-only atomic record transition; not a sanction or appeal decision.

Responses are `{ok:true,result:{operation,...}}` or `{ok:false,error:code}` with no-store headers. Errors are fixed codes (not exceptions or data). Invalid input 400, unauthenticated 401, forbidden origin/reviewer 403, disabled/unavailable match 404, unsupported method 405, conflict 409, oversized body 413, wrong media type 415, limit 429, server failure 503. Queue data is explicitly projected to contract fields. React renders user detail as text (no HTML markup); resolution requires an explicit confirmation. On access loss or failed review mutation, private queue contents are discarded and a fresh authorized read required.

## Verification and explicit remaining gates

Synthetic unit and browser tests cover disabled defaults, exact participant scope, no caller-supplied reporter/role, same-origin/auth/size validation, quota/dedupe, rechecking reviewer permissions, no stale resolution, HTML shown as text, confirmation, queue removal on revocation, keyboard activation and axe. They exercise the actual ReportService through an injected Request/Response boundary. The browser sends requests only to a test-only localhost Vite middleware, using synthetic identity headers that are never accepted by the production adapter. No real user accounts or provider requests.

Before enabling, the owner must approve and provide real session verification/revocation, secure routing, transactional durable moderation store/schema and retention/account deletion, operator role provisioning and audit, security review of production authorization and CSRF/abuse controls, Turnstile signup/queue integration and ranked replay/collusion evidence. Sanctions and appeals policy/operations remain separate. The UI does not imply those are implemented or authorize enabling them.
