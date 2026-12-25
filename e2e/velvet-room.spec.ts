import { test, expect } from 'playwright/test'

test('opens Velvet Room and returns to Compendium with no stock', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Compendium' }).click()
  await page.getByRole('button', { name: 'Velvet Room' }).click()
  const room = page.getByRole('region', { name: 'Velvet Room' })
  await expect(room.getByRole('heading', { name: 'Velvet Room' })).toBeVisible()
  await expect(room.getByRole('button', { name: 'Suggest a fusion' })).toBeDisabled()
  await expect(room.getByLabel('First Persona')).toBeVisible()
  await expect(room.getByLabel('Second Persona')).toBeVisible()
  await page.getByRole('button', { name: 'Return to Compendium' }).click()
  await expect(page.getByRole('searchbox')).toBeVisible()
})
