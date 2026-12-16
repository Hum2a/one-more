/** Matches `KEY` in `public/chunk-reload.js`. A successful boot clears it. */
export const CHUNK_RELOAD_KEY = 'one-more:asset-reload'

export function clearChunkReloadGuard(storage: Pick<Storage, 'removeItem'>): void {
  storage.removeItem(CHUNK_RELOAD_KEY)
}
