import { expect, test } from 'playwright/test'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import type { AddressInfo } from 'node:net'

test('injected spectator UI clears live frame and finished replay after actual archive consent revocation', async ({ page }) => {
  // Separate dev server for a test-only fixture: nothing is enabled in the
  // production app or default Worker. Dynamic port avoids other CI projects.
  const server = await createServer({
    configFile: false, plugins: [react()], cacheDir: 'node_modules/.vite-spectator-' + process.pid,
    server: { host: '127.0.0.1', port: 0, hmr: false },
    optimizeDeps: { noDiscovery: true, include: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime'] },
  })
  try {
    await server.listen()
    const { port } = server.httpServer!.address() as AddressInfo
    await page.goto('http://127.0.0.1:' + port + '/e2e/fixtures/spectator.html')
    await page.getByRole('button', { name: 'Spectate', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Spectator library' })
    await expect(dialog.getByRole('button', { name: /Watch finished match 1/ })).toBeVisible()
    await dialog.getByRole('button', { name: 'Watch live match' }).click()
    await expect(dialog.getByRole('region', { name: 'Delayed spectator board' })).toBeVisible()
    await expect(dialog.getByRole('button', { name: /Attack|Guard|Forfeit/ })).toHaveCount(0)
    await page.evaluate(() => (window as unknown as { __spectatorFixtureRevoke(id: string): void }).__spectatorFixtureRevoke('fixture-live'))
    await expect(dialog.getByRole('region', { name: 'Delayed spectator board' })).toHaveCount(0)
    await expect(dialog.getByText('Match unavailable or waiting for delayed frames.')).toBeVisible()
    await dialog.getByRole('button', { name: 'Finished matches' }).click()
    await dialog.getByRole('button', { name: /Watch finished match 1/ }).click()
    await expect(dialog.getByRole('region', { name: 'Replay viewer' })).toBeVisible()
    await page.evaluate(() => (window as unknown as { __spectatorFixtureRevoke(id: string): void }).__spectatorFixtureRevoke('fixture-complete'))
    await expect(dialog.getByRole('region', { name: 'Replay viewer' })).toHaveCount(0)
    await expect(dialog.getByText('That replay is no longer available.')).toBeVisible()
  } finally { await server.close() }
})
