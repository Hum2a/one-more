import { test, expect, type Page } from 'playwright/test'

type MockWindow = Window & { padConnected?: boolean; padPressed?: number[] }

async function buttons(page: Page, pressed: number[]) {
  await page.evaluate((next) => { (window as MockWindow).padPressed = next }, pressed)
  await page.waitForTimeout(110)
}

test('controller hot-plug and buttons navigate into battle', async ({ page }) => {
  test.skip(page.viewportSize()!.width < 1024, 'desktop controller smoke')
  await page.addInitScript(() => {
    const state = window as MockWindow
    state.padConnected = false
    state.padPressed = []
    Object.defineProperty(navigator, 'getGamepads', { value: () => state.padConnected ? [{
      connected: true,
      id: 'Xbox Wireless Controller',
      index: 0,
      axes: [0, 0],
      buttons: Array.from({ length: 16 }, (_, index) => ({ pressed: state.padPressed?.includes(index) ?? false })),
    }] : [] })
  })
  await page.goto('/')
  await page.evaluate(() => { (window as MockWindow).padConnected = true })
  await expect(page.getByLabel('Controller connected')).toContainText('A confirm')
  await buttons(page, [0])
  await expect(page.getByText('TEAM PREVIEW')).toBeVisible()
  await buttons(page, [])
  await buttons(page, [0])
  await expect(page.getByLabel('Commands')).toBeVisible()
  await buttons(page, [])
  await buttons(page, [0]) // highlighted first command: Attack
  await expect(page.getByRole('button', { name: /Cancel target/ })).toBeVisible()
  await buttons(page, [])
  await buttons(page, [1]) // Back
  await expect(page.getByRole('button', { name: /Cancel target/ })).toHaveCount(0)
  await page.evaluate(() => { (window as MockWindow).padConnected = false })
  await expect(page.getByLabel('Controller connected')).toHaveCount(0)
  await expect(page.getByLabel('Commands')).toBeVisible()
})

test('controller can reach settings and return without losing focus navigation', async ({ page }) => {
  test.skip(page.viewportSize()!.width < 1024, 'desktop controller smoke')
  await page.addInitScript(() => {
    const state = window as MockWindow
    state.padConnected = true
    state.padPressed = []
    Object.defineProperty(navigator, 'getGamepads', { value: () => [{
      connected: true, id: 'Sony DualSense', index: 0, axes: [0, 0],
      buttons: Array.from({ length: 16 }, (_, index) => ({ pressed: state.padPressed?.includes(index) ?? false })),
    }] })
  })
  await page.goto('/')
  await expect(page.getByLabel('Controller connected')).toContainText('Cross confirm')
  let found = false
  for (let step = 0; step < 30; step++) {
    await buttons(page, [13])
    await buttons(page, [])
    found = await page.getByRole('button', { name: 'Settings', exact: true }).evaluate((node) => node === document.activeElement)
    if (found) break
  }
  expect(found).toBe(true)
  await buttons(page, [0])
  await expect(page.getByRole('heading', { name: 'SETTINGS' })).toBeVisible()
  await buttons(page, [])
  await buttons(page, [1])
  await expect(page.getByRole('heading', { name: /ONE/ })).toBeVisible()
})


test('controller prompts track remapped buttons and survive reload', async ({ page }) => {
  test.skip(page.viewportSize()!.width < 1024, 'desktop controller smoke')
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'getGamepads', { value: () => [{ connected: true, id: 'Xbox Wireless Controller', index: 0, axes: [0, 0], buttons: [] }] })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const controller = page.getByRole('region', { name: 'Controller' })
  const confirm = controller.getByRole('combobox', { name: 'confirm', exact: true })
  const back = controller.getByRole('combobox', { name: 'back', exact: true })
  await confirm.selectOption('6')
  await back.selectOption('0')
  await confirm.selectOption('1')
  await expect(page.getByLabel('Controller connected')).toContainText('B confirm · A back')
  await page.reload()
  await expect(page.getByLabel('Controller connected')).toContainText('B confirm · A back')
})
