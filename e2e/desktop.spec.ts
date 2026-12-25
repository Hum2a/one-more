import { test, expect, type Page } from 'playwright/test'
import AxeBuilder from '@axe-core/playwright'

async function gotoHome(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /ONE/ })).toBeVisible()
}

async function startBattle(page: Page) {
  await gotoHome(page)
  await page.locator('.start-button').click()
  await expect(page.getByText('TEAM PREVIEW')).toBeVisible()
  await page.locator('.start-button').click()
  await expect(page.getByLabel('Commands')).toBeVisible()
}

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1)
}

test('layout fits the viewport with no horizontal scroll', async ({ page }) => {
  await gotoHome(page)
  await expectNoHorizontalScroll(page)
  const appWidth = await page.locator('.app').evaluate((el) => el.getBoundingClientRect().width)
  const viewport = page.viewportSize()!
  if (viewport.width <= 767) expect(appWidth).toBeLessThanOrEqual(430)
  else expect(appWidth).toBeGreaterThan(430)
  // Ultrawide content is capped and centred, not stretched edge to edge.
  if (viewport.width >= 2560) expect(appWidth).toBeLessThanOrEqual(1600)
})

test('desktop home shows all eight thieves and Start without scrolling', async ({ page }) => {
  const viewport = page.viewportSize()!
  test.skip(viewport.width < 1024, 'desktop layout only')
  await gotoHome(page)
  const cards = page.locator('.team-card')
  await expect(cards).toHaveCount(8)
  for (let i = 0; i < 8; i++) {
    const box = await cards.nth(i).boundingBox()
    expect(box).not.toBeNull()
    expect(box!.y).toBeGreaterThanOrEqual(0)
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height)
  }
  const start = await page.locator('.start-button').boundingBox()
  expect(start!.y + start!.height).toBeLessThanOrEqual(viewport.height)
})

test('a battle can be played with the mouse', async ({ page }) => {
  await startBattle(page)
  await expectNoHorizontalScroll(page)
  await page.locator('[data-kbd-command="attack"]').click()
  await expect(page.getByRole('button', { name: /Cancel target/ })).toBeVisible()
  await page.locator('.arena-unit.targetable').first().click()
  await expect(page.getByRole('button', { name: /Cancel target/ })).toHaveCount(0)
  await expect(page.locator('.log')).toContainText('The shadows stir')
})

test('phone battle keeps the command menu in the viewport', async ({ page }) => {
  const viewport = page.viewportSize()!
  test.skip(viewport.width > 767, 'phone column only')
  await startBattle(page)
  const commands = page.getByLabel('Commands')
  await expect(commands).toBeVisible()
  const box = await commands.boundingBox()
  expect(box).not.toBeNull()
  expect(box!.y).toBeGreaterThanOrEqual(0)
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height)
  const escape = page.getByRole('button', { name: /Escape/ })
  const escapeBox = await escape.boundingBox()
  expect(escapeBox).not.toBeNull()
  expect(escapeBox!.y + escapeBox!.height).toBeLessThanOrEqual(viewport.height)
})

test('a battle can be played with the keyboard only', async ({ page }) => {
  const viewport = page.viewportSize()!
  test.skip(viewport.width < 768, 'keyboard hints are a desktop affordance')
  await gotoHome(page)
  await page.keyboard.press('Enter') // start (four thieves pre-picked)
  await expect(page.getByText('TEAM PREVIEW')).toBeVisible()
  await page.keyboard.press('Enter') // begin
  await expect(page.getByLabel('Commands')).toBeVisible()
  await page.keyboard.press('1') // Attack -> targeting
  await expect(page.getByRole('button', { name: /Cancel target/ })).toBeVisible()
  await page.keyboard.press('Escape') // cancel targeting
  await expect(page.getByRole('button', { name: /Cancel target/ })).toHaveCount(0)
  await page.keyboard.press('1')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter') // confirm target
  await expect(page.getByRole('button', { name: /Cancel target/ })).toHaveCount(0)
})

test('help overlay takes focus and returns it on close', async ({ page }) => {
  const viewport = page.viewportSize()!
  test.skip(viewport.width < 1024, 'help button shows with key hints')
  await gotoHome(page)
  const help = page.getByRole('button', { name: /Help/ })
  await help.click()
  await expect(page.getByRole('dialog', { name: 'Shortcuts' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Close' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Shortcuts' })).toHaveCount(0)
  await expect(help).toBeFocused()
})

test('resizing across breakpoints mid-battle keeps battle state', async ({ page }) => {
  await startBattle(page)
  // The desktop log is a structured panel and the phone log is a recent-lines
  // list, so check the entry text they share rather than their whole chrome.
  await expect(page.locator('.log')).toContainText('The shadows stir…')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByLabel('Commands')).toBeVisible()
  await expectNoHorizontalScroll(page)
  await page.setViewportSize({ width: 3440, height: 1440 })
  await expect(page.getByLabel('Commands')).toBeVisible()
  await expectNoHorizontalScroll(page)
  await expect(page.locator('.log')).toContainText('The shadows stir…')
})

test('no serious or critical axe violations on home and battle', async ({ page }) => {
  await gotoHome(page)
  const home = await new AxeBuilder({ page }).analyze()
  expect(home.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([])
  await page.locator('.start-button').click()
  await page.locator('.start-button').click()
  await expect(page.getByLabel('Commands')).toBeVisible()
  const battle = await new AxeBuilder({ page }).analyze()
  expect(battle.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([])
})

test('team presets and roster occupy separate layout regions', async ({ page }) => {
  await gotoHome(page)
  const result = await page.evaluate(() => {
    const roster = document.querySelector('.home-team')!.getBoundingClientRect()
    const presets = document.querySelector('.home-team-code')!.getBoundingClientRect()
    return { rosterBottom: roster.bottom, presetsTop: presets.top }
  })
  expect(result.presetsTop).toBeGreaterThanOrEqual(result.rosterBottom - 1)
})

test('screenshots: home, preview and battle (empty-frame build)', async ({ page }, testInfo) => {
  test.skip(!['phone', 'desktop'].includes(testInfo.project.name), 'baselines at phone and desktop only')
  await gotoHome(page)
  // Pin a font present on both dev machines and CI runners, or system-font
  // metric differences swamp the pixel comparison.
  await page.addStyleTag({ content: "* { font-family: 'DejaVu Sans', sans-serif !important; }" })
  await expect(page).toHaveScreenshot('home.png')
  await page.locator('.start-button').click()
  await expect(page.getByText('TEAM PREVIEW')).toBeVisible()
  await expect(page).toHaveScreenshot('preview.png', { mask: [page.locator('.arena')] })
  await page.locator('.start-button').click()
  await expect(page.getByLabel('Commands')).toBeVisible()
  await expect(page).toHaveScreenshot('battle.png', {
    mask: [page.locator('.arena'), page.locator('.log'), page.locator('.turn-order')],
  })
})
