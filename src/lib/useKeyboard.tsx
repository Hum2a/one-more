import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { activeCombatant, escapeChance } from '../engine'
import { useSession } from '../ui/SessionProvider'
import {
  SHORTCUT_HELP,
  commandAvailability,
  cycleIndex,
  isActivatableTarget,
  isTypingTarget,
  listShape,
  resolveShortcut,
  type ShortcutIntent,
} from './keyboard'
import { useShowKeyHints } from './useLayout'
import { bindingForHint, resolveBoundKey } from './keybindings'

interface KeyboardUi {
  showHints: boolean
  hint: (label: string) => string
  engaged: boolean
  index: number
  helpOpen: boolean
  openHelp: () => void
  closeHelp: () => void
  current: (index: number) => boolean
}

const KeyboardContext = createContext<KeyboardUi | null>(null)

const idleUi: KeyboardUi = {
  showHints: false,
  hint: (label) => label,
  engaged: false,
  index: 0,
  helpOpen: false,
  openHelp: () => {},
  closeHelp: () => {},
  current: () => false,
}

export function useKeyboardUi(): KeyboardUi {
  return useContext(KeyboardContext) ?? idleUi
}

export function KeyHint({ children }: { children: string }) {
  const { showHints, hint } = useKeyboardUi()
  if (!showHints) return null
  return <kbd className="key-hint" aria-hidden="true">{hint(children)}</kbd>
}

export function HelpButton() {
  const { showHints, openHelp } = useKeyboardUi()
  if (!showHints) return null
  return (
    <button type="button" className="ghost-btn" onClick={openHelp}>
      Help<KeyHint>?</KeyHint>
    </button>
  )
}

function listItems(): HTMLButtonElement[] {
  const list = document.querySelector('[data-kbd-list]')
  if (!list) return []
  return [...list.querySelectorAll<HTMLButtonElement>('[data-kbd-item]')]
}

function foreignModalOpen(): boolean {
  return document.querySelector('[aria-modal="true"]:not([data-kbd-layer])') != null
}

export function KeyboardProvider({ children }: { children: ReactNode }) {
  const session = useSession()
  const sessionRef = useRef(session)
  sessionRef.current = session
  const showHints = useShowKeyHints()
  const [helpOpen, setHelpOpen] = useState(false)
  const [index, setIndex] = useState(0)
  const [engaged, setEngaged] = useState(false)
  const indexRef = useRef(0)
  const helpRef = useRef(false)
  const engagedRef = useRef(false)
  helpRef.current = helpOpen

  const battle = session.battle
  const scope = [
    session.screen,
    battle?.phase ?? '',
    battle?.activeUid ?? '',
    battle?.round ?? '',
    session.menu,
    session.pending ? `${session.pending.action}:${session.pending.skillId ?? ''}:${session.pending.itemId ?? ''}` : '',
  ].join('|')

  useEffect(() => {
    const items = listItems()
    const first = items.findIndex((item) => !item.disabled)
    const next = first >= 0 ? first : 0
    indexRef.current = next
    engagedRef.current = false
    setIndex(next)
    setEngaged(false)
  }, [scope])

  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-kbd-index]') : null
      if (!target?.dataset.kbdIndex || !target.closest('[data-kbd-list]')) return
      const next = Number(target.dataset.kbdIndex)
      if (!Number.isInteger(next)) return
      indexRef.current = next
      setIndex(next)
    }
    document.addEventListener('focusin', onFocus)
    return () => document.removeEventListener('focusin', onFocus)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const api = sessionRef.current
      const battleNow = api.battle
      const shape = listShape({
        screen: api.screen,
        phase: battleNow?.phase ?? null,
        menu: api.menu,
        pending: api.pending != null,
      })
      const active = battleNow ? activeCombatant(battleNow) : null
      const enabled = commandAvailability({
        playerTurn: battleNow?.phase === 'player',
        ammo: active?.ammo ?? 0,
        downShotUsed: battleNow?.downShotUsed ?? true,
        oneMore: battleNow?.pendingOneMore ?? false,
        escapeChance: battleNow ? escapeChance(battleNow) : 0,
      })
      const intent = resolveShortcut({
        key: resolveBoundKey(event.key, api.prefs.keybindings),
        repeat: event.repeat,
        mod: event.ctrlKey || event.metaKey || event.altKey,
        shift: event.shiftKey,
        typing: isTypingTarget(event.target),
        composing: event.isComposing,
        activatable: isActivatableTarget(event.target),
        onListItem: event.target instanceof Element && event.target.closest('[data-kbd-item]') != null,
        blocked: foreignModalOpen(),
        screen: api.screen,
        phase: battleNow?.phase ?? null,
        menu: api.menu,
        pending: api.pending != null,
        confirmOpen: api.confirm != null,
        helpOpen: helpRef.current,
        inspectOpen: api.inspectUid != null,
        teamReady: api.team.length === 4,
        oneMore: battleNow?.pendingOneMore ?? false,
        hasList: shape.hasList,
        listCols: shape.cols,
        tabCycles: shape.tabCycles,
        wasd: shape.wasd,
        commandEnabled: enabled,
      })
      if (intent.type === 'none' || intent.type === 'native') return
      event.preventDefault()
      applyIntent(intent)
    }

    const highlightedUid = (): string | null => {
      const api = sessionRef.current
      const item = listItems()[indexRef.current]
      if (item?.dataset.unitUid) return item.dataset.unitUid
      if (api.negotiateTargetUid) return api.negotiateTargetUid
      return api.battle?.activeUid || null
    }

    const applyIntent = (intent: ShortcutIntent) => {
      const api = sessionRef.current
      switch (intent.type) {
        case 'mute':
          api.setMutedUi(!api.muted)
          break
        case 'help-open':
          helpRef.current = true
          setHelpOpen(true)
          break
        case 'help-close':
          helpRef.current = false
          setHelpOpen(false)
          break
        case 'inspect-close':
          api.closeInspect()
          break
        case 'inspect': {
          const uid = highlightedUid()
          if (uid) api.toggleInspect(uid)
          break
        }
        case 'move': {
          const items = listItems()
          if (items.length === 0) break
          const next = cycleIndex(indexRef.current, intent.delta, items.length, (i) => items[i].disabled)
          indexRef.current = next
          engagedRef.current = true
          setIndex(next)
          setEngaged(true)
          const item = items[next]
          if (!item.disabled) item.focus()
          if (api.battle?.phase === 'holdup' && item.dataset.unitUid) api.setNegotiateTargetUid(item.dataset.unitUid)
          break
        }
        case 'confirm-item': {
          const items = listItems()
          const item = items[indexRef.current]
          if (item && !item.disabled) item.click()
          break
        }
        case 'confirm-primary': {
          const primary = document.querySelector<HTMLButtonElement>('[data-kbd-primary]')
          if (primary && !primary.disabled) primary.click()
          break
        }
        case 'cancel': {
          const cancel = document.querySelector<HTMLButtonElement>('[data-kbd-cancel]')
          if (cancel) cancel.click()
          break
        }
        case 'command': {
          const button = document.querySelector<HTMLButtonElement>(`[data-kbd-command="${intent.command}"]`)
          if (button && !button.disabled) button.click()
          else if (intent.command === 'baton') api.setMenu('baton', true)
          break
        }
        case 'all-out': {
          const button = document.querySelector<HTMLButtonElement>('[data-kbd-command="all-out"]')
          if (button) button.click()
          else api.doAction({ type: 'all-out' })
          break
        }
        case 'spare': {
          const button = document.querySelector<HTMLButtonElement>('[data-kbd-command="spare"]')
          if (button) button.click()
          else api.doAction({ type: 'spare' })
          break
        }
        case 'menu':
          api.setScreen('home')
          break
        case 'speed-cycle':
          api.cycleSpeed()
          break
        case 'skip':
          api.skipFx()
          break
        case 'auto-toggle':
          if (api.auto.enabled) api.stopAuto()
          else api.startAuto()
          break
        default:
          break
      }
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const value = useMemo<KeyboardUi>(() => ({
    showHints,
    hint: (label) => bindingForHint(label, session.prefs.keybindings),
    engaged,
    index,
    helpOpen,
    openHelp: () => { helpRef.current = true; setHelpOpen(true) },
    closeHelp: () => { helpRef.current = false; setHelpOpen(false) },
    current: (itemIndex: number) => engaged && itemIndex === index,
  }), [showHints, engaged, index, helpOpen, session.prefs.keybindings])

  return (
    <KeyboardContext.Provider value={value}>
      {children}
      {helpOpen && <HelpOverlay onClose={() => { helpRef.current = false; setHelpOpen(false) }} />}
    </KeyboardContext.Provider>
  )
}

function HelpOverlay({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const bindings = useSession().prefs.keybindings
  useEffect(() => {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeRef.current?.focus()
    return () => { if (trigger?.isConnected) trigger.focus() }
  }, [])
  return (
    <div className="help-layer" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section
        className="help-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcut-help-title"
        data-kbd-layer="help"
      >
        <div className="help-card-head">
          <h2 id="shortcut-help-title">Shortcuts</h2>
          <button ref={closeRef} type="button" className="ghost-btn" onClick={onClose}>Close</button>
        </div>
        <ul>
          {SHORTCUT_HELP.map((row) => (
            <li key={row.keys}>
              <kbd>{row.keys.replace(/1 – 8|Enter|Esc|\b[ABIFKTMHS]\b/g, (key) => key === '1 – 8' ? Array.from({ length: 8 }, (_, i) => bindings[['attack', 'gun', 'down-shot', 'persona', 'item', 'guard', 'baton', 'escape'][i] as keyof typeof bindings]).join(' / ') : bindingForHint(key, bindings))}</kbd>
              <span>{row.action}</span>
            </li>
          ))}
        </ul>
        <p className="hint-line">These wait while you type in a field. During an enemy turn, only mute and this list respond.</p>
      </section>
    </div>
  )
}
