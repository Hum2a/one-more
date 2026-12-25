import { expect, test } from 'playwright/test'

test('two people can pick teams and finish an offline match', async ({ page }) => {
  await page.goto('/?flag.multiplayer=1')
  await page.getByRole('button', { name: 'Local PvP' }).click()
  const p1 = page.getByRole('region', { name: 'P1 team selection' })
  await expect(p1).toBeVisible()
  for (let i = 0; i < 4; i++) await p1.locator('.hotseat-pick-grid button').nth(i).click()
  await p1.getByRole('button', { name: 'Lock P1 team and pass device' }).click()

  await expect(page.getByRole('region', { name: 'Pass device for team selection' })).toBeVisible()
  await expect(page.locator('.hotseat-pick-grid')).toHaveCount(0)
  await page.getByRole('button', { name: 'P2 Ready' }).focus()
  await page.keyboard.press('Enter')
  const p2 = page.getByRole('region', { name: 'P2 team selection' })
  for (let i = 4; i < 8; i++) await p2.locator('.hotseat-pick-grid button').nth(i).click()
  await p2.getByRole('button', { name: 'Start match' }).click()

  for (let turn = 0; turn < 150; turn++) {
    if (await page.getByRole('button', { name: 'Rematch' }).count()) break
    if (await page.getByRole('button', { name: /P[12] Ready/ }).count()) {
      await expect(page.locator('.hotseat-teams')).toHaveCount(0)
      await expect(page.getByRole('region', { name: 'Local replays' })).toHaveCount(0)
      await page.getByRole('button', { name: /P[12] Ready/ }).click()
    } else {
      const target = page.getByLabel('Target', { exact: true })
      await expect(target).toBeVisible()
      if (await target.locator('option').count() > 1) await target.selectOption({ index: 1 })
      await page.getByRole('button', { name: /^Attack / }).click()
    }
  }
  await expect(page.getByRole('button', { name: 'Rematch' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Watch match 1/ })).toBeVisible()
  await page.getByRole('button', { name: /Watch match 1/ }).click()
  await expect(page.getByRole('region', { name: 'Replay viewer' })).toBeVisible()
  await expect(page.getByLabel('Replay board')).toBeVisible()
  await page.getByRole('button', { name: 'Next action' }).click()
  await expect(page.getByText(/Step 1 of/)).toBeVisible()
  await page.getByRole('button', { name: 'Close replay' }).click()
  await page.reload()
  await page.getByRole('button', { name: 'Local PvP' }).click()
  await expect(page.getByRole('button', { name: /Watch match 1/ })).toBeVisible()
  await page.getByRole('button', { name: /Watch match 1/ }).click()
  await expect(page.getByLabel('Replay board')).toBeVisible()
  await page.getByRole('button', { name: 'Close replay' }).click()
  await expect(page.getByRole('region', { name: 'P1 team selection' })).toBeVisible()
})
