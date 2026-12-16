import { routeAssetRequest, type AssetEnv } from './assets'

export default {
  fetch(request: Request, env: AssetEnv): Promise<Response> {
    return routeAssetRequest(request, env)
  },
}
