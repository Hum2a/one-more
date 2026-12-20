/**
 * Headless balance simulation launcher. `npm run sim -- --help` for options.
 * Bundles scripts/sim/*.ts with esbuild into a temp dir (the engine imports are
 * extensionless), then runs the CLI. Worker threads load the same bundle.
 */
import { build } from 'esbuild'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = new URL('./sim/', import.meta.url)
const outdir = mkdtempSync(join(tmpdir(), 'one-more-sim-'))
let code = 1
try {
  await build({
    entryPoints: { cli: new URL('cli.ts', root).pathname.replace(/^\/([A-Za-z]:)/, '$1'), worker: new URL('worker.ts', root).pathname.replace(/^\/([A-Za-z]:)/, '$1') },
    outdir,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    outExtension: { '.js': '.mjs' },
    logLevel: 'warning',
  })
  const { main } = await import(pathToFileURL(join(outdir, 'cli.mjs')).href)
  code = await main(process.argv.slice(2))
} catch (error) {
  console.error(error instanceof Error ? error.stack : error)
} finally {
  rmSync(outdir, { recursive: true, force: true })
}
process.exit(code)
