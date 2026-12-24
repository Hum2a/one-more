# Feature flags and staging

Typed registry in `src/lib/flags.ts`: `renderer3d`, `multiplayer`, `cloudSync`. All default **off**.

## Override order

1. Defaults (safe / off)
2. Build env: `VITE_FLAG_RENDERER3D=true`, `VITE_FLAG_MULTIPLAYER=true`, `VITE_FLAG_CLOUD_SYNC=true`
3. `localStorage['one-more:flags']` — `{"renderer3d":true}`
4. URL: `?flag.renderer3d=1` or `?flags=renderer3d,multiplayer` (`-cloudSync` forces off)

URL and localStorage change the running tab without a rebuild. Env requires a rebuild.

## Staging

There is **no** Cloudflare preview deploy and **no** `one-more-staging` Worker (owner policy; ADR 0002). Production remains the dispatch-only Deploy workflow. Fork PRs never receive `P5_ASSETS_KEY`.

To try a build before production:

```bash
npm run build
npm run preview
# or npm run dev, then ?flag.renderer3d=1
```

Promotion: merge to `main`, then Actions → Deploy → Run workflow (or `repository_dispatch` `production-deploy`).
