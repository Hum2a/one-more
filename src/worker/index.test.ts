import { describe, expect, it } from 'vitest'
import {
  HTML_CACHE,
  IMMUTABLE_ASSET_CACHE,
  MISSING_ASSET_CACHE,
  isBundledAssetPath,
  isSpaHtmlFallback,
  routeAssetRequest,
  type AssetEnv,
} from './assets'

function assetEnv(response: Response): AssetEnv {
  return { ASSETS: { fetch: async () => response } }
}

describe('bundled asset paths', () => {
  it('matches hashed Vite bundles and nothing else', () => {
    expect(isBundledAssetPath('/assets/index-abc.js')).toBe(true)
    expect(isBundledAssetPath('/assets/index-abc.css')).toBe(true)
    expect(isBundledAssetPath('/assets/')).toBe(true)
    expect(isBundledAssetPath('/')).toBe(false)
    expect(isBundledAssetPath('/index.html')).toBe(false)
    expect(isBundledAssetPath('/p5/sprite.webp')).toBe(false)
    expect(isBundledAssetPath('/not-assets/file.js')).toBe(false)
  })

  it('treats the SPA html shell as a missing asset', () => {
    expect(isSpaHtmlFallback(200, 'text/html; charset=utf-8')).toBe(true)
    expect(isSpaHtmlFallback(404, 'text/plain')).toBe(true)
    expect(isSpaHtmlFallback(200, 'application/javascript')).toBe(false)
    expect(isSpaHtmlFallback(200, 'text/css')).toBe(false)
  })
})

describe('asset worker', () => {
  it('returns a plain 404 when a missing bundle is served as html', async () => {
    const response = await routeAssetRequest(
      new Request('https://one-more.humza.website/assets/does-not-exist.js'),
      assetEnv(new Response('<!doctype html><html></html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' },
      })),
    )
    expect(response.status).toBe(404)
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8')
    expect(response.headers.get('cache-control')).toBe(MISSING_ASSET_CACHE)
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expect(await response.text()).toBe('Not found')
  })

  it('keeps a real hashed bundle and marks it immutable', async () => {
    const response = await routeAssetRequest(
      new Request('https://one-more.humza.website/assets/index-abc.js'),
      assetEnv(new Response('console.log(1)', {
        status: 200,
        headers: { 'content-type': 'application/javascript', 'cache-control': 'public, max-age=0, must-revalidate' },
      })),
    )
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('application/javascript')
    expect(response.headers.get('cache-control')).toBe(IMMUTABLE_ASSET_CACHE)
    expect(await response.text()).toBe('console.log(1)')
  })

  it('still serves the shell for other paths and does not cache it', async () => {
    const response = await routeAssetRequest(
      new Request('https://one-more.humza.website/'),
      assetEnv(new Response('<!doctype html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      })),
    )
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe(HTML_CACHE)
    expect(await response.text()).toContain('html')
  })
})
