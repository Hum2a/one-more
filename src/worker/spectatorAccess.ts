/** Internal adapter for a trusted server-resolved principal. This composes the
 * real archive for fixtures and eventual request handlers, never a browser
 * route or credential provider. */
import type { SpectatorBrowserAdapter } from '../multiplayer/spectatorClient'
import type { SpectatorArchive } from './spectatorArchive'

export function bindSpectatorArchive(
  archive: SpectatorArchive,
  authenticate: () => Promise<{ accountId: string } | null>,
  blocked: (actor: string, target: string) => boolean,
  now: () => number = Date.now,
): SpectatorBrowserAdapter {
  const viewer = async (signal: AbortSignal) => {
    if (signal.aborted) return null
    try {
      const identity = await authenticate()
      return !signal.aborted && identity && identity.accountId ? identity.accountId : null
    } catch { return null }
  }
  return {
    async listFinished(signal) {
      const actor = await viewer(signal)
      return actor ? archive.listFinished(actor, now(), blocked) : []
    },
    async watch(matchId, signal) {
      const actor = await viewer(signal)
      return actor ? archive.watch(actor, matchId, now(), blocked) : null
    },
    async readReplay(shareId, signal) {
      const actor = await viewer(signal)
      return actor ? archive.readReplay(actor, shareId, now(), blocked) : null
    },
  }
}
