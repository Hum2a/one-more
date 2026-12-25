import { test, expect } from 'playwright/test'

test('cloud sync is visibly unavailable and performs no requests without a transport', async ({ page }) => {
  const requests: string[] = []
  page.on('request', request => { if (request.method() === 'POST' || /\/api\//.test(request.url())) requests.push(request.url()) })
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const section = page.getByRole('region', { name: 'Cloud sync' })
  await expect(section.getByRole('status')).toContainText('unavailable')
  await expect(section.getByRole('button', { name: 'Enable cloud sync' })).toBeDisabled()
  expect(requests).toEqual([])
})
