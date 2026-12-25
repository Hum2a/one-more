import { test, expect } from 'playwright/test'

test('compendium filters by arcana and displays neutral art in the keyless build', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /compendium/i }).click()
  await expect(page.getByRole('heading', { name: 'COMPENDIUM' })).toBeVisible()
  await page.getByRole('searchbox').fill('Fool')
  await page.getByRole('button', { name: /Arsène/ }).click()
  const detail = page.getByRole('region', { name: 'Persona details' })
  await expect(detail).toContainText('Fool')
  await expect(detail).toContainText('Stats:')
  await expect(detail.locator('.art-frame')).toHaveCount(1)
  await expect(detail.locator('img')).toHaveCount(0)
  const width = await page.evaluate(() => ({ viewport: innerWidth, content: document.documentElement.scrollWidth }))
  expect(width.content).toBeLessThanOrEqual(width.viewport + 1)
  await page.getByRole('searchbox').fill('no-such-arcana')
  await expect(page.getByText('No matching entries.')).toBeVisible()
})
