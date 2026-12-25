import { test, expect, type Page } from 'playwright/test'
import AxeBuilder from '@axe-core/playwright'

async function noHorizontalOverflow(page: Page) {
  const widths = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }))
  expect(widths.document).toBeLessThanOrEqual(widths.viewport + 1)
}

async function noClippedControls(page: Page) {
  const clipped = await page.locator('button, select, .affinity-cell').evaluateAll((nodes) => nodes
    .filter((node) => node.getClientRects().length > 0 && (node.scrollWidth > node.clientWidth + 2 || node.scrollHeight > node.clientHeight + 2))
    .map((node) => ({ text: node.textContent?.trim().slice(0, 45), width: [node.clientWidth, node.scrollWidth], height: [node.clientHeight, node.scrollHeight] })))
  expect(clipped).toEqual([])
}

test('saved accessibility settings reduce motion and allow 200% text', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('combobox', { name: 'Motion' }).selectOption('reduce')
  await page.getByRole('combobox', { name: 'Affinity palette' }).selectOption('blue-amber')
  await page.getByRole('checkbox', { name: 'High contrast' }).check()
  await page.getByRole('checkbox', { name: /Reading font/ }).check()
  await page.getByRole('combobox', { name: 'Text size' }).selectOption('double')
  await expect.poll(() => page.locator('html').getAttribute('data-motion')).toBe('reduce')
  await expect.poll(() => page.locator('html').getAttribute('data-contrast')).toBe('high')
  await expect.poll(() => page.locator('html').evaluate((node) => getComputedStyle(node).fontSize)).toBe('32px')
  await noHorizontalOverflow(page)
  await noClippedControls(page)
  await page.reload()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Text size' })).toHaveValue('double')
  await expect(page.getByRole('combobox', { name: 'Motion' })).toHaveValue('reduce')
  await noHorizontalOverflow(page)
  await page.getByRole('button', { name: /Menu/ }).first().click()
  await noHorizontalOverflow(page)
  await noClippedControls(page)
  await page.locator('.start-button').click()
  await noHorizontalOverflow(page)
  await noClippedControls(page)
  await page.locator('.start-button').click()
  const firstAnnouncement = await page.getByTestId('battle-announcement').textContent()
  expect(firstAnnouncement).toBeTruthy()
  await page.locator('[data-kbd-command="attack"]').click()
  await page.locator('.arena-unit.targetable').first().click()
  await expect.poll(() => page.getByTestId('battle-announcement').textContent()).not.toBe(firstAnnouncement)
  await noHorizontalOverflow(page)
  await noClippedControls(page)
})

test('axe has no serious or critical findings on the primary screens', async ({ page }) => {
  await page.goto('/')
  const audit = async () => {
    const result = await new AxeBuilder({ page }).analyze()
    expect(result.violations.filter((item) => item.impact === 'serious' || item.impact === 'critical')).toEqual([])
  }
  await audit()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await audit()
  await page.getByRole('button', { name: /Menu/ }).first().click()
  await page.getByRole('button', { name: 'Codex' }).click()
  await audit()
  await page.getByRole('button', { name: /Menu/ }).first().click()
  await page.getByRole('button', { name: 'Bestiary' }).click()
  await audit()
  await page.getByRole('button', { name: /Menu/ }).first().click()
  await page.locator('.start-button').click()
  await audit()
  await page.locator('.start-button').click()
  await audit()
})
