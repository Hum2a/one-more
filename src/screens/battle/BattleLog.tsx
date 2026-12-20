import { memo, useEffect, useMemo, useRef, useState } from 'react'
import {
  CATEGORY_LABEL, LOG_CATEGORIES, exportJson, exportText, filterEntries, groupByRound,
  type LogCategory, type LogEntry,
} from '../../lib/battleLog'
import { useSession } from '../../ui/SessionProvider'

const LogRow = memo(function LogRow({ entry }: { entry: LogEntry }) {
  return (
    <li className="log-row" data-category={entry.category}>
      <span className="log-cat" aria-hidden="true">{CATEGORY_LABEL[entry.category]}</span>
      <span className="log-text"><span className="sr-only">{CATEGORY_LABEL[entry.category]}: </span>{entry.text}</span>
    </li>
  )
})

interface BattleLogProps {
  /** Inline on desktop, or a bottom sheet on phones and tablets. */
  variant: 'panel' | 'sheet'
  onClose?: () => void
}

/**
 * Searchable, filterable record of every engine event, grouped by round.
 * Rounds that are collapsed render no rows, which keeps long fights light.
 */
export function BattleLog({ variant, onClose }: BattleLogProps) {
  const { battle, record } = useSession()
  const [categories, setCategories] = useState<ReadonlySet<LogCategory>>(() => new Set(LOG_CATEGORIES))
  const [unitUid, setUnitUid] = useState('')
  const [query, setQuery] = useState('')
  const [toggled, setToggled] = useState<Record<number, boolean>>({})
  const [notice, setNotice] = useState('')
  const [manualCopy, setManualCopy] = useState('')
  const scrollRef = useRef<HTMLDivElement | null>(null)

  const entries = record?.entries
  const allCategories = categories.size === LOG_CATEGORIES.length
  const filtering = !allCategories || unitUid !== '' || query.trim() !== ''
  const visible = useMemo(
    () => filterEntries(entries ?? [], { categories: allCategories ? undefined : categories, unitUid: unitUid || null, query }),
    [entries, categories, allCategories, unitUid, query],
  )
  const groups = useMemo(() => groupByRound(visible), [visible])
  const units = useMemo(() => (battle ? [...battle.party, ...battle.enemies] : []), [battle?.battleId]) // eslint-disable-line react-hooks/exhaustive-deps
  const currentRound = battle?.round ?? 1
  const total = entries?.length ?? 0

  useEffect(() => {
    const el = scrollRef.current
    if (el && !filtering) el.scrollTop = el.scrollHeight
  }, [total, filtering])

  useEffect(() => {
    if (variant !== 'sheet' || !onClose) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); onClose() } }
    const node = scrollRef.current?.closest('.log-sheet')
    node?.addEventListener('keydown', onKey as EventListener)
    return () => node?.removeEventListener('keydown', onKey as EventListener)
  }, [variant, onClose])

  if (!battle || !record) return null

  const isOpen = (round: number) => toggled[round] ?? (filtering || round === currentRound)
  const toggleCategory = (category: LogCategory) => {
    setCategories((current) => {
      const next = new Set(current)
      if (next.has(category)) next.delete(category)
      else next.add(category)
      return next
    })
  }
  const copy = async (kind: 'text' | 'json') => {
    const payload = kind === 'json' ? exportJson(record, battle) : exportText(record, battle, filtering ? visible : record.entries)
    try {
      await navigator.clipboard.writeText(payload)
      setManualCopy('')
      setNotice(kind === 'json' ? 'Copied JSON with seed and actions.' : 'Copied log text.')
    } catch {
      setManualCopy(payload)
      setNotice('Clipboard is blocked. Select the text below and copy it.')
    }
  }

  const body = (
    <>
      <div className="log-controls">
      <div className="log-head">
        <h2 className="log-title">Battle log <span className="hint">{filtering ? `${visible.length} of ${total}` : total}</span></h2>
        {variant === 'sheet' && onClose && <button type="button" className="ghost-btn" onClick={onClose}>Close</button>}
      </div>
      <div className="log-filters" role="group" aria-label="Log categories">
        {LOG_CATEGORIES.map((category) => (
          <button key={category} type="button" className={`log-chip${categories.has(category) ? ' selected' : ''}`} aria-pressed={categories.has(category)} onClick={() => toggleCategory(category)}>
            {CATEGORY_LABEL[category]}
          </button>
        ))}
      </div>
      <div className="log-search">
        <label>
          <span className="sr-only">Show actions for</span>
          <select value={unitUid} onChange={(event) => setUnitUid(event.target.value)} aria-label="Jump to a unit's actions">
            <option value="">All units</option>
            {units.map((unit) => <option key={unit.uid} value={unit.uid}>{unit.name}</option>)}
          </select>
        </label>
        <label>
          <span className="sr-only">Search the log</span>
          <input type="search" value={query} placeholder="Search" aria-label="Search the log" onChange={(event) => setQuery(event.target.value)} />
        </label>
        {filtering && (
          <button type="button" className="ghost-btn" onClick={() => { setCategories(new Set(LOG_CATEGORIES)); setUnitUid(''); setQuery('') }}>Reset</button>
        )}
      </div>
      <div className="log-actions">
        <button type="button" className="ghost-btn" onClick={() => void copy('text')}>Copy text</button>
        <button type="button" className="ghost-btn" onClick={() => void copy('json')}>Copy JSON</button>
      </div>
      </div>
      <div className="log-scroll" ref={scrollRef} tabIndex={0} role="region" aria-label="Battle log entries">
        {groups.length === 0 && <p className="log-empty">No entries match.</p>}
        {groups.map((group) => {
          const open = isOpen(group.round)
          return (
            <section key={group.round} className="log-round">
              <h3>
                <button type="button" className="log-round-btn" aria-expanded={open} onClick={() => setToggled((current) => ({ ...current, [group.round]: !open }))}>
                  <span aria-hidden="true">{open ? '▾' : '▸'}</span> Round {group.round} <span className="hint">{group.entries.length}</span>
                </button>
              </h3>
              {open && <ol className="log-rows">{group.entries.map((entry) => <LogRow key={entry.id} entry={entry} />)}</ol>}
            </section>
          )
        })}
      </div>
      <p className="sr-only" role="status" aria-live="polite">{notice}</p>
      {notice && <p className="hint-line" aria-hidden="true">{notice}</p>}
      {manualCopy && <textarea className="log-manual" readOnly value={manualCopy} aria-label="Log export" onFocus={(event) => event.currentTarget.select()} />}
    </>
  )

  if (variant === 'sheet') {
    return <div className="log-sheet" role="dialog" aria-label="Battle log">{body}</div>
  }
  return <section className="log log-panel" aria-label="Battle log">{body}</section>
}
