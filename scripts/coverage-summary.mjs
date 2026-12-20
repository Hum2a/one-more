/**
 * Print the engine coverage table from coverage/coverage-summary.json and, in
 * GitHub Actions, append it to the job summary. Report only: the gate itself is
 * the `coverage.thresholds` block in vite.config.ts.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs'

const file = new URL('../coverage/coverage-summary.json', import.meta.url)
if (!existsSync(file)) {
  console.log('No coverage summary found (run `npm run test:coverage` first).')
  process.exit(0)
}
const summary = JSON.parse(readFileSync(file, 'utf8'))
const metrics = ['lines', 'statements', 'functions', 'branches']
const pct = (entry, key) => `${entry[key].pct.toFixed(1)}%`

const rows = Object.entries(summary)
  .filter(([name]) => name !== 'total')
  .map(([name, entry]) => [name.replace(/^.*[\\/]src[\\/]engine[\\/]/, ''), entry])
  .sort((a, b) => a[0].localeCompare(b[0]))

const lines = [
  '### Engine coverage (src/engine)',
  '',
  `| File | ${metrics.join(' | ')} |`,
  `| --- | ${metrics.map(() => '---:').join(' | ')} |`,
  ...rows.map(([name, entry]) => `| ${name} | ${metrics.map((m) => pct(entry, m)).join(' | ')} |`),
  `| **Total** | ${metrics.map((m) => `**${pct(summary.total, m)}**`).join(' | ')} |`,
  '',
  'Thresholds are enforced in `vite.config.ts` (`coverage.thresholds`). See docs/testing.md.',
]
console.log(lines.join('\n'))
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`)
