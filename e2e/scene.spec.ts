import { expect, test } from 'playwright/test'

test('scene transition blocks input then restores focus', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await page.locator('.start-button').click()
  await expect(page.locator('.scene-host')).toHaveAttribute('data-scene', 'preview')
  await expect(page.locator('.scene-content')).toHaveAttribute('inert', '')
  await expect(page.locator('.scene-content')).not.toHaveAttribute('inert')
  await expect(page.locator('.preview-screen')).toBeFocused()
})

test('reduced motion changes screens immediately', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.locator('.start-button').click()
  await expect(page.locator('.scene-host')).toHaveAttribute('data-scene', 'preview')
  await expect(page.locator('.scene-host')).toHaveAttribute('data-transition', 'none')
  await expect(page.locator('.preview-screen')).toBeFocused()
})


test('shop navigation uses scene transitions and Escape returns to home', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Shop', exact: true }).click()
  await expect(page.locator('.scene-host')).toHaveAttribute('data-scene', 'shop')
  await expect(page.locator('.scene-content')).toHaveAttribute('inert', '')
  await page.keyboard.press('Escape')
  await expect(page.locator('.scene-host')).toHaveAttribute('data-scene', 'shop')
  await expect(page.locator('.scene-content')).not.toHaveAttribute('inert')
  await expect(page.locator('.shop-screen')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('.scene-host')).toHaveAttribute('data-scene', 'home')
})


test('saved in-app reduced motion bypasses scene inert transition even without OS preference', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('combobox', { name: 'Motion' }).selectOption('reduce')
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduce')
  await page.getByRole('button', { name: /Menu/ }).first().click()
  await expect(page.locator('.scene-host')).toHaveAttribute('data-scene', 'home')
  await expect(page.locator('.scene-host')).toHaveAttribute('data-transition', 'none')
  await expect(page.locator('.scene-content')).not.toHaveAttribute('inert')
  await page.locator('.start-button').click()
  await expect(page.locator('.scene-host')).toHaveAttribute('data-scene', 'preview')
  await expect(page.locator('.scene-host')).toHaveAttribute('data-transition', 'none')
})
