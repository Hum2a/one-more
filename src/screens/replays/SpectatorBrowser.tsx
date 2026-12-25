import { useEffect, useRef, useState } from 'react'
import { decodeFinishedList, decodeFinishedReplay, decodeSpectatorFrame, DEFAULT_SPECTATOR_DELAY_MS, SPECTATOR_REFRESH_MS, type FinishedReplaySummary, type SpectatorBrowserAdapter } from '../../multiplayer/spectatorClient'
import type { TimestampedFrame } from '../../multiplayer/spectator'
import type { ReplayRecord } from '../../multiplayer/replay'
import { ReplayViewer } from '../hotseat/ReplayViewer'
import './soloReplay.css'

export function SpectatorBoard({ frame }: { frame: TimestampedFrame }) {
  return <section aria-label="Delayed spectator board">
    <p role="status">Round {frame.round} · {frame.winner ? (frame.winner === 'draw' ? 'Draw' : frame.winner.toUpperCase() + ' wins') : frame.activePlayer.toUpperCase() + ' acts'}</p>
    <div className="hotseat-teams">
      {(['p1', 'p2'] as const).map((player) => <section key={player} aria-label={player.toUpperCase() + ' team'}>
        <h3>{player.toUpperCase()}</h3>
        <ul>{frame.units[player].map((unit) => <li key={unit.uid}><span>{unit.name}{unit.down ? ' · Down' : ''}</span><span>{unit.hp}/{unit.maxHp} HP</span></li>)}</ul>
      </section>)}
    </div>
  </section>
}
interface BrowserProps { adapter: SpectatorBrowserAdapter; liveMatchId?: string }
export function SpectatorBrowser({ adapter, liveMatchId }: BrowserProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'finished' | 'live'>('finished')
  const [frame, setFrame] = useState<TimestampedFrame | null>(null)
  const [items, setItems] = useState<FinishedReplaySummary[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [replay, setReplay] = useState<ReplayRecord | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [notice, setNotice] = useState('')
  const close = () => { setOpen(false); setFrame(null); setReplay(null); setItems([]); setSelectedId(null); trigger.current?.focus() }

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [open])
  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    const { signal } = controller
    let timer: number | undefined
    setLoading(true)
    setFailed(false)
    setFrame(null)
    setReplay(null)
    setItems([])
    async function refresh() {
      try {
        if (tab === 'live') {
          const result = liveMatchId ? decodeSpectatorFrame(await adapter.watch(liveMatchId, signal)) : null
          if (signal.aborted) return
          // A denied, retracted or expired frame is cleared immediately.
          setFrame(result)
        } else {
          const list = decodeFinishedList(await adapter.listFinished(signal))
          if (signal.aborted) return
          setItems(list)
          if (selectedId) {
            if (!list.some((item) => item.shareId === selectedId)) {
              setReplay(null); setSelectedId(null); setNotice('That replay is no longer available.')
            } else {
              const result = decodeFinishedReplay(await adapter.readReplay(selectedId, signal))
              if (signal.aborted) return
              if (!result) { setReplay(null); setSelectedId(null); setNotice('That replay is no longer available.') }
              else setReplay((current) => current?.finalHash === result.finalHash ? current : result)
            }
          }
        }
        if (!signal.aborted) setFailed(false)
      } catch {
        if (!signal.aborted) { setFrame(null); setReplay(null); setItems([]); setFailed(true) }
      } finally {
        if (!signal.aborted) {
          setLoading(false)
          timer = window.setTimeout(() => { void refresh() }, SPECTATOR_REFRESH_MS)
        }
      }
    }
    void refresh()
    return () => { controller.abort(); if (timer !== undefined) window.clearTimeout(timer) }
  }, [adapter, open, tab, liveMatchId, selectedId])

  return <>
    <button ref={trigger} type="button" className="ghost-btn" onClick={() => { setOpen(true); setNotice(''); setTab('finished') }}>Spectate</button>
    {open && <dialog ref={dialog} aria-label="Spectator library" aria-modal="true" className="solo-replay-dialog" onCancel={(e) => { e.preventDefault(); close() }}>
      <header className="solo-replay-toolbar"><h2>Spectator library</h2><button type="button" autoFocus onClick={close}>Close spectator library</button></header>
      <div className="solo-replay-toolbar">
        <button type="button" aria-pressed={tab === 'finished'} onClick={() => { setTab('finished'); setSelectedId(null); setNotice('') }}>Finished matches</button>
        {liveMatchId && <button type="button" aria-pressed={tab === 'live'} onClick={() => { setTab('live'); setSelectedId(null); setNotice('') }}>Watch live match</button>}
      </div>
      <p>Viewing requires both players' permission. Block settings and retention apply. Live frames are delayed by {DEFAULT_SPECTATOR_DELAY_MS / 1000} seconds.</p>
      {failed && <p role="status">Spectating unavailable. Retrying…</p>}
      {notice && <p role="status">{notice}</p>}
      {loading && <p role="status">Loading…</p>}
      {tab === 'live' && !loading && !failed && (frame ? <SpectatorBoard frame={frame} /> : <p role="status">Match unavailable or waiting for delayed frames.</p>)}
      {tab === 'finished' && !loading && !failed && (replay && selectedId ? <ReplayViewer key={selectedId} replay={replay} onClose={() => { setSelectedId(null); setReplay(null) }} /> :
        items.length ? <ul>{items.map((item, i) => <li key={item.shareId} className="solo-replay-record">
          <button type="button" onClick={() => { setNotice(''); setSelectedId(item.shareId) }}>Watch finished match {i + 1} · {item.winner === 'draw' ? 'Draw' : item.winner?.toUpperCase() + ' wins'} · {item.actions} actions</button>
          <p>Available until {new Date(item.expiresAtMs).toLocaleString()}</p>
        </li>)}</ul> : <p>No available finished matches.</p>)}
    </dialog>}
  </>
}
