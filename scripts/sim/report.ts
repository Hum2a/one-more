import type { Aggregate, Encounter, Tuning } from './types.ts'

export interface CellReport {
  encounter: string
  enemyIds: string[]
  tuning: Tuning
  battles: number
  winRate: number
  lossRate: number
  escapeRate: number
  timeoutRate: number
  errors: number
  avgRounds: number
  avgPartyTurns: number
  avgDamageTaken: number
  avgSpUsed: number
  weaknessHitRate: number
  allOutPerBattle: number
  allOutBattleRate: number
  avgOneMores: number
  avgYen: number
  flag: 'ok' | 'too-hard' | 'too-easy'
  skillPickRates: Record<string, number>
  firstError?: string
}

export interface Bounds { minWin: number; maxWin: number }

const ratio = (a: number, b: number) => (b === 0 ? 0 : a / b)
const round = (n: number, digits = 4) => Math.round(n * 10 ** digits) / 10 ** digits

export function summarize(encounter: Encounter, tuning: Tuning, agg: Aggregate, bounds: Bounds): CellReport {
  const decided = agg.battles
  const winRate = ratio(agg.won, decided)
  const totalPicks = Object.values(agg.picks).reduce((a, b) => a + b, 0)
  const skillPickRates = Object.fromEntries(
    Object.entries(agg.picks).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k, v]) => [k, round(ratio(v, totalPicks))]),
  )
  return {
    encounter: encounter.name, enemyIds: encounter.enemyIds, tuning, battles: agg.battles,
    winRate: round(winRate), lossRate: round(ratio(agg.lost, decided)), escapeRate: round(ratio(agg.escaped, decided)),
    timeoutRate: round(ratio(agg.timeout, decided)), errors: agg.errors,
    avgRounds: round(ratio(agg.sumRounds, decided), 2), avgPartyTurns: round(ratio(agg.sumPartyTurns, decided), 2),
    avgDamageTaken: round(ratio(agg.sumDamageTaken, decided), 1), avgSpUsed: round(ratio(agg.sumSpUsed, decided), 1),
    weaknessHitRate: round(ratio(agg.weakHits, agg.landedHits)), allOutPerBattle: round(ratio(agg.sumAllOuts, decided), 3),
    allOutBattleRate: round(ratio(agg.battlesWithAllOut, decided)), avgOneMores: round(ratio(agg.sumOneMores, decided), 2),
    avgYen: round(ratio(agg.sumYen, decided), 0),
    flag: winRate < bounds.minWin ? 'too-hard' : winRate > bounds.maxWin ? 'too-easy' : 'ok',
    skillPickRates, firstError: agg.firstError,
  }
}

const pct = (n: number) => `${(n * 100).toFixed(1)}%`

function pad(text: string, width: number, right = false): string {
  return right ? text.padStart(width) : text.padEnd(width)
}

export function renderTable(cells: CellReport[], opts: { topSkills?: number } = {}): string {
  const head = ['encounter', 'tuning', 'n', 'win', 'turns', 'rounds', 'dmg taken', 'SP', 'weak hit', 'all-out', 'flag']
  const rows = cells.map((c) => [
    c.encounter, tuningLabel(c.tuning), String(c.battles), pct(c.winRate), c.avgPartyTurns.toFixed(1), c.avgRounds.toFixed(1),
    c.avgDamageTaken.toFixed(0), c.avgSpUsed.toFixed(0), pct(c.weaknessHitRate), pct(c.allOutBattleRate),
    c.flag === 'ok' ? '' : c.flag === 'too-hard' ? 'TOO HARD' : 'TOO EASY',
  ])
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)))
  const line = (cols: string[]) => cols.map((col, i) => pad(col, widths[i], i >= 2 && i <= 9)).join('  ').trimEnd()
  const out = [line(head), widths.map((w) => '-'.repeat(w)).join('  '), ...rows.map(line)]
  const top = opts.topSkills ?? 8
  for (const c of cells) {
    const picks = Object.entries(c.skillPickRates).slice(0, top).map(([k, v]) => `${k} ${pct(v)}`).join(', ')
    out.push('', `${c.encounter} [${tuningLabel(c.tuning)}]: picks: ${picks || 'none'}`)
    if (c.errors > 0) out.push(`  ${c.errors} battle(s) threw: ${c.firstError}`)
    if (c.timeoutRate > 0) out.push(`  ${pct(c.timeoutRate)} of battles hit the step cap`)
  }
  return out.join('\n')
}

export function tuningLabel(t: Tuning): string {
  const parts: string[] = [t.difficulty]
  if (t.enemyHpScale !== 1) parts.push(`eHP x${t.enemyHpScale}`)
  if (t.enemyStatScale !== 1) parts.push(`eStat x${t.enemyStatScale}`)
  if (t.partyHpScale !== 1) parts.push(`pHP x${t.partyHpScale}`)
  if (t.partyStatScale !== 1) parts.push(`pStat x${t.partyStatScale}`)
  return parts.join(' ')
}

const csvCell = (value: string | number) => (/[",\n]/.test(String(value)) ? `"${String(value).replace(/"/g, '""')}"` : String(value))

export function renderCsv(cells: CellReport[]): string {
  const head = [
    'encounter', 'enemies', 'difficulty', 'enemyHpScale', 'enemyStatScale', 'partyHpScale', 'partyStatScale', 'battles',
    'winRate', 'lossRate', 'escapeRate', 'timeoutRate', 'errors', 'avgRounds', 'avgPartyTurns', 'avgDamageTaken',
    'avgSpUsed', 'weaknessHitRate', 'allOutPerBattle', 'allOutBattleRate', 'avgOneMores', 'avgYen', 'flag',
  ]
  const rows = cells.map((c) => [
    c.encounter, c.enemyIds.join('+'), c.tuning.difficulty, c.tuning.enemyHpScale, c.tuning.enemyStatScale, c.tuning.partyHpScale,
    c.tuning.partyStatScale, c.battles, c.winRate, c.lossRate, c.escapeRate, c.timeoutRate, c.errors, c.avgRounds, c.avgPartyTurns,
    c.avgDamageTaken, c.avgSpUsed, c.weaknessHitRate, c.allOutPerBattle, c.allOutBattleRate, c.avgOneMores, c.avgYen, c.flag,
  ])
  return [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n') + '\n'
}
