import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('..', import.meta.url))
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)) })
  })
}
async function waitForServer(url, server) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error('Fixture dev server exited')
    try { if ((await fetch(url)).ok) return } catch { /* booting */ }
    await new Promise((resolve) => setTimeout(resolve, 150))
  }
  throw new Error('Fixture dev server unavailable')
}

describe('local raid board with four injected player controllers', () => {
  let server, browser, url
  beforeAll(async () => {
    const port = await freePort()
    url = 'http://127.0.0.1:' + port + '/e2e/fixtures/raid-board.html'
    server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'], { cwd: root, stdio: 'ignore' })
    await waitForServer(url, server)
    const { chromium } = await import('playwright')
    browser = await chromium.launch({ headless: true })
  }, 30000)
  afterAll(async () => { await browser?.close(); server?.kill('SIGTERM') })

  const activeSeat = async (page) => Number(await page.locator('output[aria-label="Local active seat"]').textContent())
  const version = async (page) => Number(await page.locator('output[aria-label="Local state version"]').textContent())
  const choose = async (page, seat) => {
    await page.getByRole('button', { name: 'Seat ' + seat, exact: true }).click()
    await page.locator('[data-raid-status="Your turn"]').waitFor()
  }
  const submit = async (page, label, target) => {
    const previous = await version(page)
    const controls = page.getByRole('region', { name: 'Raid commands' })
    await controls.getByRole('button', { name: new RegExp('^' + label + '(?: |$)', 'i') }).click()
    const targets = page.getByRole('group', { name: 'Target for ' + label })
    const button = target ? targets.getByRole('button', { name: target, exact: true }) : targets.getByRole('button').first()
    await button.click()
    await page.waitForFunction((before) => Number(document.querySelector('output[aria-label="Local state version"]').textContent) > before, previous)
  }

  it('owns actions per seat and reconnects an AI substitute at phone size', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    try {
      await page.goto(url)
      await page.getByRole('heading', { name: 'Boss raid' }).waitFor()
      const active = await activeSeat(page)
      const observer = active % 4 + 1
      await page.getByRole('button', { name: 'Seat ' + observer, exact: true }).click()
      await page.locator('[data-raid-status="Waiting for teammate"]').waitFor()
      expect(await page.getByRole('region', { name: 'Raid commands' }).getByRole('button').count()).toBe(0)
      await choose(page, active)
      await page.getByRole('region', { name: 'Raid commands' }).getByRole('button', { name:'Attack', exact:true }).click()
      await page.getByRole('group', { name:'Target for Attack' }).getByRole('button', { name:'Gilded Automaton', exact:true }).waitFor()
      await page.getByRole('group', { name:'Target for Attack' }).getByRole('button', { name:'Cancel' }).click()
      await page.getByRole('button', { name:'Disconnect selected seat' }).click()
      expect(await page.getByText('AI substitute', { exact:true }).count()).toBe(1)
      expect(await page.getByText('AI substitute turn', { exact:false }).count()).toBeGreaterThan(0)
      await page.getByRole('button', { name:'Reconnect selected seat' }).click()
      expect(await page.getByText('AI substitute', { exact:true }).count()).toBe(0)
      const previous = await version(page)
      await page.getByRole('button', { name:'Advance host clock' }).click()
      await page.waitForFunction((before) => Number(document.querySelector('output[aria-label="Local state version"]').textContent) > before, previous)
      expect(await page.getByText('AI timed-out turn', { exact:false }).count()).toBeGreaterThan(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
    } finally { await page.close() }
  }, 30000)

  it('completes a real four-seat boss raid by following projected commands', async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
    try {
      await page.goto(url)
      await page.getByRole('heading', { name:'Boss raid' }).waitFor()
      const acted = new Set()
      for (let step = 0; step < 70; step++) {
        const status = await page.locator('[data-raid-status]').getAttribute('data-raid-status')
        if (status === 'Raid won') break
        expect(status).not.toBe('Raid lost')
        const seat = await activeSeat(page)
        expect(seat).toBeGreaterThan(0)
        await choose(page, seat)
        acted.add(seat)
        const controls = page.getByRole('region', { name:'Raid commands' })
        const readUnits = (name) => page.getByRole('region', { name }).locator('.raid-card').evaluateAll((cards) => cards.map((card) => {
          const meter = card.querySelector('meter')
          return { name: card.querySelector('.raid-unit-title strong').textContent, hp: meter.value, ratio: meter.value / meter.max }
        }))
        const party = await readUnits('Party controllers')
        const foes = (await readUnits('Raid bosses')).filter((unit) => unit.hp > 0).sort((a,b) => a.hp - b.hp)
        const dead = party.find((unit) => unit.hp === 0)
        const hurt = party.filter((unit) => unit.hp > 0 && unit.ratio < .4).sort((a,b) => a.ratio - b.ratio)[0]
        let label = 'Attack', target = foes[0]?.name
        if (await controls.getByRole('button', { name:'All-Out Attack', exact:true }).count()) { label = 'All-Out Attack'; target = undefined }
        else if (dead && await controls.getByRole('button', { name:/^Revival Bead/ }).count()) { label = 'Revival Bead'; target = dead.name }
        else if (hurt && await controls.getByRole('button', { name:/^Medicine/ }).count()) { label = 'Medicine'; target = hurt.name }
        else if (await controls.getByRole('button', { name:/^Gun\b/ }).count()) label = 'Gun'
        // The authority lists only legal targets; choose a target, never inject raw actions.
        await submit(page, label, target)
      }
      expect(await page.locator('[data-raid-status]').getAttribute('data-raid-status')).toBe('Raid won')
      expect([...acted].sort()).toEqual([1, 2, 3, 4])
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
    } finally { await page.close() }
  }, 60000)
})
