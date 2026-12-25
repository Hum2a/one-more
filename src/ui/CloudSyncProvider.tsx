import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { CloudSyncClient, EMPTY_SYNC_VIEW, type CloudSyncTransport, type SyncCheckpoint, type SyncView } from '../lib/cloudSyncClient'
import { openSaveAdapter } from '../lib/save'
import { useSession } from './SessionProvider'

const CHECKPOINT_KEY = 'one-more:cloud-sync-checkpoint'
const safeScreen = (screen: string) => !['battle', 'preview', 'hotseat', 'lobby', 'online', 'raid'].includes(screen)
interface CloudSyncUi extends SyncView { enable: () => void; disable: () => void; sync: () => void; resolve: (choice: 'keep-local' | 'keep-cloud') => void }
const inactive: CloudSyncUi = { ...EMPTY_SYNC_VIEW, enable: () => {}, disable: () => {}, sync: () => {}, resolve: () => {} }
const CloudSyncContext = createContext<CloudSyncUi>(inactive)
export function useCloudSync() { return useContext(CloudSyncContext) }

/** No transport is supplied by the production App. The section remains disabled
 * until an account-aware transport is explicitly injected. */
export function CloudSyncProvider({ children, transport }: { children: ReactNode; transport?: CloudSyncTransport }) {
  const session = useSession()
  const sessionRef = useRef(session); sessionRef.current = session
  const clientRef = useRef<CloudSyncClient | null>(null)
  const [view, setView] = useState<SyncView>(EMPTY_SYNC_VIEW)
  useEffect(() => {
    if (!transport) { setView(EMPTY_SYNC_VIEW); return }
    let stopped = false; let wake: (() => void) | null = null; let retry: number | null = null
    void (async () => {
      const adapter = await openSaveAdapter(); if (stopped) return
      const client = new CloudSyncClient({ transport,
        store: { async load() { const data = await adapter.get(CHECKPOINT_KEY); return data ? JSON.parse(data) as SyncCheckpoint : null }, async write(data) { if (data) await adapter.set(CHECKPOINT_KEY, JSON.stringify(data)); else await adapter.remove(CHECKPOINT_KEY) } },
        local: () => ({ document: sessionRef.current.getSyncDocument(), online: navigator.onLine, safeToSync: safeScreen(sessionRef.current.screen) }),
        apply: (doc) => sessionRef.current.applySyncedSave(doc), notify: setView })
      clientRef.current = client; wake = () => { void client.tick() }
      window.addEventListener('online', wake); window.addEventListener('offline', wake); window.addEventListener('focus', wake)
      retry = window.setInterval(() => { if (client.status.enabled && navigator.onLine && safeScreen(sessionRef.current.screen)) void client.tick() }, 30_000)
      await client.start()
    })()
    return () => { stopped = true; if (retry !== null) window.clearInterval(retry); clientRef.current?.dispose(); clientRef.current = null; if (wake) { window.removeEventListener('online', wake); window.removeEventListener('offline', wake); window.removeEventListener('focus', wake) } }
  }, [transport])
  // Recheck only when opted in and there is a meaningful local/save screen change;
  // one quiet second batches edits before an authenticated upload. Never sync mid-battle.
  useEffect(() => {
    if (!view.enabled || !safeScreen(session.screen) || !session.saveReady) return
    const timeout = window.setTimeout(() => { void clientRef.current?.tick() }, 1000)
    return () => window.clearTimeout(timeout)
  }, [view.enabled, session.screen, session.saveReady, session.saveDoc?.checksum])
  const value: CloudSyncUi = { ...view, enable: () => { void clientRef.current?.enable() }, disable: () => { void clientRef.current?.disable() }, sync: () => { void clientRef.current?.tick() }, resolve: (choice) => { void clientRef.current?.tick(choice) } }
  return <CloudSyncContext.Provider value={value}>{children}</CloudSyncContext.Provider>
}
