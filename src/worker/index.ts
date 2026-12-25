import { routeAssetRequest, type AssetEnv } from './assets'
import { routeCloudSyncRequest, type CloudSyncGateway } from './cloudSyncGateway'

/** Default Worker is static and disabled for cloud sync. No binding is added.
 * A reviewed server setup may explicitly inject trusted services. */
export function createWorkerHandler(sync?: CloudSyncGateway) {
  return {
    async fetch(request: Request, env: AssetEnv): Promise<Response> {
      return await routeCloudSyncRequest(request, sync) ?? routeAssetRequest(request, env)
    },
  }
}

export default createWorkerHandler()
