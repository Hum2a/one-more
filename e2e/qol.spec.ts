import { test, expect, type Page } from 'playwright/test'

async function gotoHome(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /ONE/ })).toBeVisible()
}

test('settings, codex and bestiary open from home', async ({ page }) => {
  await gotoHome(page)
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'SETTINGS' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Audio' })).toBeVisible()
  await expect(page.getByLabel('Master')).toBeVisible()
  await page.getByRole('checkbox', { name: /Confirm before escape/ }).uncheck()
  await page.getByRole('button', { name: '← Menu' }).click()
  await expect(page.getByRole('heading', { name: /ONE/ })).toBeVisible()

  await page.getByRole('button', { name: 'Codex' }).click()
  await expect(page.getByRole('heading', { name: 'CODEX' })).toBeVisible()
  await page.getByLabel('Search').fill('Baton')
  await expect(page.getByRole('heading', { name: 'Baton Pass' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: /ONE/ })).toBeVisible()

  await page.getByRole('button', { name: 'Bestiary' }).click()
  await expect(page.getByRole('heading', { name: 'BESTIARY' })).toBeVisible()
})

test('compendium filters entries and keeps unowned art hidden', async ({ page }) => {
  await gotoHome(page)
  await page.getByRole('button', { name: 'Compendium' }).click()
  await expect(page.getByRole('heading', { name: 'COMPENDIUM' })).toBeVisible()
  await page.getByRole('searchbox', { name: /Filter by name/ }).fill('slime')
  await expect(page.getByLabel('Persona entries').getByRole('button')).toHaveCount(1)
  await page.getByLabel('Persona entries').getByRole('button').click()
  await expect(page.getByLabel('Persona details').locator('img')).toHaveCount(0)
  await page.getByRole('checkbox', { name: 'Owned only' }).check()
  await expect(page.getByText('No matching entries.')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: /ONE/ })).toBeVisible()
})

test('skill targeting backs out to the Persona list', async ({ page }) => {
  await gotoHome(page)
  await page.locator('.start-button').click()
  await expect(page.getByText('TEAM PREVIEW')).toBeVisible()
  await page.locator('.start-button').click()
  await expect(page.getByLabel('Commands')).toBeVisible()
  await page.locator('[data-kbd-command="persona"]').click()
  await expect(page.getByRole('button', { name: /← Back/ })).toBeVisible()
  const skill = page.locator('.skill-row').first()
  await skill.click()
  await expect(page.getByRole('button', { name: /Cancel target/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.skill-list')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-kbd-command="persona"]')).toBeVisible()
})

test('analysis opens inspect with unknown affinities', async ({ page }) => {
  await gotoHome(page)
  await page.locator('.start-button').click()
  await page.locator('.start-button').click()
  await expect(page.getByLabel('Commands')).toBeVisible()
  await page.getByRole('button', { name: 'Analysis' }).click()
  await expect(page.getByRole('dialog')).toContainText('???')
})

test('guided battle is skippable', async ({ page }) => {
  await gotoHome(page)
  await page.getByRole('button', { name: 'First battle' }).click()
  await expect(page.getByRole('region', { name: 'Tutorial' })).toBeVisible()
  await page.getByRole('button', { name: 'Skip tutorial' }).click()
  await expect(page.getByRole('heading', { name: /ONE/ })).toBeVisible()
})
