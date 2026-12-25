import { useCloudSync } from '../../ui/CloudSyncProvider'

export function CloudSyncSettings() {
  const sync = useCloudSync()
  return (
    <section aria-labelledby="cloud-sync-heading">
      <h2 id="cloud-sync-heading">Cloud sync</h2>
      <p className="save-note">Optional account-backed sync of saves, settings and weakness memory. Local saving works even when disconnected.</p>
      <p role="status" aria-live="polite">{sync.message}</p>
      {sync.identity && !sync.identity.guest && <p className="save-note">Signed in as {sync.identity.displayName}</p>}
      {sync.lastSyncedAt !== null && <p className="save-note">Last synced: <time dateTime={new Date(sync.lastSyncedAt).toISOString()}>{new Date(sync.lastSyncedAt).toLocaleString()}</time></p>}
      {sync.enabled ? (
        <div className="command-row"><button type="button" className="ghost-btn" onClick={sync.sync} disabled={sync.status === 'syncing' || sync.status === 'conflict'}>Sync now</button><button type="button" className="ghost-btn" onClick={sync.disable}>Turn off cloud sync</button></div>
      ) : (
        <><p className="save-note">Enabling shares the current local save with this signed-in account. Existing cloud progress may require a conflict decision.</p><button type="button" className="ghost-btn" disabled={!sync.identity || sync.identity.guest || sync.status === 'offline' || sync.status === 'unavailable'} onClick={sync.enable}>Enable cloud sync</button></>
      )}
      {sync.status === 'conflict' && (
        <div className="confirm-panel" aria-labelledby="cloud-conflict-heading">
          <h3 id="cloud-conflict-heading">Resolve cloud save conflict</h3>
          <p>Independent changes are kept. Choose which version wins where edits conflict.</p>
          <ul>{sync.conflictPaths.map((path) => <li key={path}>{path}</li>)}</ul>
          <div className="command-row"><button type="button" className="command" onClick={() => sync.resolve('keep-local')}>Keep local</button><button type="button" className="command" onClick={() => sync.resolve('keep-cloud')}>Keep cloud</button></div>
        </div>
      )}
    </section>
  )
}
