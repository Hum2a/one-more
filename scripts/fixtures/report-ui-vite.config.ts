import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { ReportService, type Report } from '../../src/worker/reportService'
import { handleReportHttp } from '../../src/worker/reportHttp'

/** Test-only HTTP server. Synthetic principals and per-fixture memory only.
 * This plugin is never loaded by the production Vite config/Worker. */
const fixtures = new Map<string, { reports: Report[]; canReview: boolean }>()
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'synthetic-report-http-fixture',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          if (req.url !== '/fixture-only-not-routed' && req.url !== '/fixture-only-revoke') return next()
          const session = req.headers['x-fixture-session']
          const actor = req.headers['x-fixture-actor']
          const origin = `http://${req.headers.host}`
          if (typeof session !== 'string' || !/^[a-f0-9-]{36}$/.test(session) || typeof actor !== 'string' ||
              !['reporter', 'moderator', 'signed-out'].includes(actor) || !origin.startsWith('http://127.0.0.1:')) {
            res.writeHead(400).end(); return
          }
          let state = fixtures.get(session)
          if (!state) { state = { reports: [], canReview: true }; fixtures.set(session, state) }
          if (req.url === '/fixture-only-revoke') {
            if (actor !== 'moderator' || req.headers.origin !== origin || req.method !== 'POST') { res.writeHead(403).end(); return }
            state.canReview = false
            res.writeHead(204).end()
            return
          }
          const authority = {
            async participants(matchId: string) { return matchId === 'match-demo' ? ['reporter', 'opponent'] : [] },
            async canReview(accountId: string) { return state!.canReview && accountId === 'moderator' },
          }
          const service = new ReportService({
            async transact(fn) {
              const copy = structuredClone(state!.reports)
              const result = fn(copy)
              state!.reports = copy
              return result
            },
          }, authority)
          try {
            const headers = new Headers()
            for (const [name, value] of Object.entries(req.headers)) {
              if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(',') : value)
            }
            const chunks: Buffer[] = []
            let size = 0
            for await (const chunk of req) {
              const buffer = Buffer.from(chunk)
              size += buffer.byteLength
              if (size > 4096) { res.writeHead(413).end(); return }
              chunks.push(buffer)
            }
            const response = await handleReportHttp(new Request(`${origin}${req.url}`, {
              method: req.method, headers,
              ...(req.method === 'POST' ? { body: new Uint8Array(Buffer.concat(chunks)) } : {}),
            }), {
              enabled: true, expectedOrigin: origin, authority, service, now: () => 123,
              authenticate: async () => actor === 'signed-out' ? null : { accountId: actor },
            })
            res.writeHead(response.status, Object.fromEntries(response.headers))
            res.end(await response.text())
          } catch { res.writeHead(500).end() }
        })
      },
    },
  ],
  // Geometry dev-server tests run concurrently with this fixture.
  cacheDir: 'node_modules/.vite-report-ui-fixture',
  optimizeDeps: { include: ['react', 'react-dom/client', 'react/jsx-dev-runtime'] },
})
