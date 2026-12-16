/**
 * Routing helpers for the One More! asset Worker.
 *
 * Hashed files live under `/assets/*`. After a deploy, a tab that still has
 * the previous `index.html` requests bundles that are no longer on the
 * server. SPA mode would answer those with `index.html` and a 200, and the
 * browser would try to run HTML as JavaScript. Misses under `/assets/`
 * return a real 404 instead. Every other miss still falls through to the
 * SPA shell.
 */

export const HTML_CACHE = 'no-cache, max-age=0, must-revalidate'
export const IMMUTABLE_ASSET_CACHE = 'public, max-age=31536000, immutable'
export const MISSING_ASSET_CACHE = 'no-store'

export interface AssetBinding {
  fetch(input: Request): Promise<Response>
}

export interface AssetEnv {
  ASSETS: AssetBinding
}

export function isBundledAssetPath(pathname: string): boolean {
  return pathname === '/assets' || pathname.startsWith('/assets/')
}

export function isHtmlContentType(contentType: string | null): boolean {
  const type = (contentType ?? '').split(';')[0]?.trim().toLowerCase() ?? ''
  return type === 'text/html' || type === 'application/xhtml+xml'
}

/** SPA fallback serves `index.html` with 200. A bare 404 is also a miss. */
export function isSpaHtmlFallback(status: number, contentType: string | null): boolean {
  if (status === 404) return true
  return isHtmlContentType(contentType)
}

export function missingAssetResponse(): Response {
  return new Response('Not found', {
    status: 404,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': MISSING_ASSET_CACHE,
      'x-content-type-options': 'nosniff',
    },
  })
}

export function withCacheControl(response: Response, cacheControl: string): Response {
  const headers = new Headers(response.headers)
  headers.set('cache-control', cacheControl)
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

export async function routeAssetRequest(request: Request, env: AssetEnv): Promise<Response> {
  const { pathname } = new URL(request.url)
  const asset = await env.ASSETS.fetch(request)
  if (isBundledAssetPath(pathname)) {
    if (isSpaHtmlFallback(asset.status, asset.headers.get('content-type'))) {
      await asset.body?.cancel()
      return missingAssetResponse()
    }
    return withCacheControl(asset, IMMUTABLE_ASSET_CACHE)
  }
  if (isHtmlContentType(asset.headers.get('content-type'))) return withCacheControl(asset, HTML_CACHE)
  return asset
}
