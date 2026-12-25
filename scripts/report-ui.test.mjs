import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { AxeBuilder } from '@axe-core/playwright'

const root = fileURLToPath(new URL('..', import.meta.url))
function freePort() {
  return new Promise((resolve, reject) => {
    const socket = createServer()
    socket.once('error', reject)
    socket.listen(0, '127.0.0.1', () => {
      const { port } = socket.address()
      socket.close(() => resolve(port))
    })
  })
}
async function waitForServer(url, child) {
  const deadline = Date.now() + 20000
  while (Date.now() < deadline && child.exitCode == null) {
    try { if ((await fetch(url)).ok) return } catch { /* booting */ }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Synthetic report fixture server did not start')
}

async function openFixture(browser, url) {
  const context = await browser.newContext({ viewport: { width: 430, height: 932 } })
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('requestfailed', (request) => errors.push(`request failed: ${new URL(request.url()).pathname}`))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })
  async function diagnostic(error) {
    const body = await page.locator('body').textContent({ timeout: 1000 }).catch(() => '')
    throw new Error(`${error.message}
Fixture errors: ${errors.join('; ').slice(0, 1000)}
Fixture body: ${body?.slice(0, 1200)}`)
  }
  try {
    const response = await page.goto(url)
    if (!response?.ok()) throw new Error(`Fixture navigation HTTP ${response?.status()}`)
    await page.getByRole('heading', { name: 'Synthetic moderation UI fixture' }).waitFor()
    return { page, context, diagnostic }
  } catch (error) {
    try { await diagnostic(error) } finally { await context.close() }
  }
}

describe('synthetic in-browser moderation workflow', () => {
  let server, browser, url
  beforeAll(async () => {
    const port = await freePort()
    url = `http://127.0.0.1:${port}/scripts/fixtures/report-ui-harness.html`
    server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--config', 'scripts/fixtures/report-ui-vite.config.ts'], {
      cwd: root, stdio: ['ignore', 'ignore', 'ignore'],
    })
    const { chromium } = await import('playwright')
    browser = await chromium.launch({ headless: true })
    await waitForServer(url, server)
  }, 30000)
  afterAll(async () => {
    await browser?.close()
    server?.kill('SIGTERM')
  })

  it('remains disabled until explicit injection/enablement; non-reviewers cannot see queue data', async () => {
    const { page, context, diagnostic } = await openFixture(browser, url)
    try {
      await page.getByRole('heading', { name: 'Synthetic moderation UI fixture' }).waitFor()
      expect(await page.getByRole('region', { name: 'Report a match participant' }).count()).toBe(0)
      await page.getByLabel('Enable fixture').check()
      await page.getByRole('button', { name: 'Submit report' }).waitFor()
      await page.getByText('Moderator access is required.').waitFor()
      expect(await page.getByRole('combobox', { name: 'Participant', exact: true }).locator('option').allTextContents()).toEqual(['Opponent'])
      expect(await page.getByLabel('Synthetic request history').textContent()).not.toContain('queue')
      const violations = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
      expect(violations).toEqual([])
      await page.getByLabel('Synthetic identity').selectOption('signed-out')
      await page.getByText('Sign in again to continue.').first().waitFor()
      expect(await page.getByRole('button', { name: 'Submit report' }).count()).toBe(0)
    } catch (error) { await diagnostic(error) } finally { await context.close() }
  }, 20000)

  it('submits a real domain record, renders untrusted details as text and requires resolution confirmation', async () => {
    const { page, context, diagnostic } = await openFixture(browser, url)
    try {
      await page.getByLabel('Enable fixture').check()
      await page.getByLabel('Reason').selectOption('harassment')
      await page.getByLabel('Details (optional)').fill('<img src=x onerror=alert(1)>')
      await page.getByRole('button', { name: 'Submit report' }).click()
      await page.getByText('Report received.', { exact: false }).waitFor()
      await page.getByLabel('Synthetic identity').selectOption('moderator')
      await page.getByRole('article', { name: 'Report: Harassment' }).waitFor()
      expect(await page.locator('.report-detail').textContent()).toBe('<img src=x onerror=alert(1)>')
      expect(await page.locator('.report-detail img').count()).toBe(0)
      await page.getByRole('button', { name: 'Escalate', exact: true }).click()
      await page.getByRole('button', { name: 'Cancel', exact: true }).click()
      expect(await page.getByRole('button', { name: 'Confirm escalation' }).count()).toBe(0)
      await page.getByRole('button', { name: 'Escalate', exact: true }).click()
      await page.getByRole('button', { name: 'Confirm escalation' }).press('Enter')
      await page.getByText('No pending reports.').waitFor()
      await page.getByText('Report escalated for separate review.', { exact: false }).waitFor()
      const violations = (await new AxeBuilder({ page }).analyze()).violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
      expect(violations).toEqual([])
    } catch (error) { await diagnostic(error) } finally { await context.close() }
  }, 20000)

  it('clears a loaded queue on role revocation and does not resolve an unauthorized request', async () => {
    const { page, context, diagnostic } = await openFixture(browser, url)
    try {
      await page.getByLabel('Enable fixture').check()
      await page.getByLabel('Details (optional)').fill('Synthetic private report')
      await page.getByRole('button', { name: 'Submit report' }).click()
      await page.getByText('Report received.', { exact: false }).waitFor()
      await page.getByLabel('Synthetic identity').selectOption('moderator')
      await page.getByText('Synthetic private report').waitFor()
      await page.getByRole('button', { name: 'Dismiss', exact: true }).click()
      const revoke = page.getByRole('button', { name: 'Revoke moderator role' })
      await revoke.click()
      await page.waitForFunction(() => [...document.querySelectorAll('button')].some((button) => button.textContent === 'Revoke moderator role' && button.disabled))
      await page.getByRole('button', { name: 'Confirm dismissal' }).click()
      await page.getByText('This action is unavailable.', { exact: true }).waitFor()
      expect(await page.getByText('Synthetic private report', { exact: true }).count()).toBe(0)
      await page.getByRole('button', { name: 'Refresh queue' }).click()
      await page.getByText('Moderator access is required.').waitFor()
      expect(await page.getByRole('article').count()).toBe(0)
    } catch (error) { await diagnostic(error) } finally { await context.close() }
  }, 20000)
})
