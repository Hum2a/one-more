import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('..', import.meta.url))

const DESKTOP = [
  [1024, 768],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
]
const NAMES = ['Joker · Arsène', 'Skull · Captain Kidd', 'Panther · Carmen', 'Mona · Mercurius']

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

function waitForServer(url, child) {
  const started = Date.now()
  let log = ''
  const onData = (chunk) => { log = (log + chunk.toString()).slice(-2000) }
  child.stdout?.on('data', onData)
  child.stderr?.on('data', onData)
  return new Promise((resolve, reject) => {
    const tick = async () => {
      if (child.exitCode != null) {
        reject(new Error(`vite exited ${child.exitCode} at ${url}\n${log}`))
        return
      }
      try {
        const response = await fetch(url)
        if (response.ok) { resolve(); return }
      } catch { /* booting */ }
      if (Date.now() - started > 20000) reject(new Error(`vite did not start at ${url}\n${log}`))
      else setTimeout(tick, 150)
    }
    tick()
  })
}

async function geometry(page) {
  return page.evaluate(() => {
    const arena = document.querySelector('.arena')
    const arenaBox = arena.getBoundingClientRect()
    const arenaStyle = getComputedStyle(arena)
    const clip = {
      left: arenaBox.left + parseFloat(arenaStyle.borderLeftWidth),
      right: arenaBox.right - parseFloat(arenaStyle.borderRightWidth),
      top: arenaBox.top + parseFloat(arenaStyle.borderTopWidth),
      bottom: arenaBox.bottom - parseFloat(arenaStyle.borderBottomWidth),
    }
    const rows = (selector) => [...document.querySelectorAll(selector)].map((unit, index, all) => {
      const plate = unit.querySelector('.plate').getBoundingClientRect()
      const sprite = unit.querySelector('.sprite-wrap').getBoundingClientRect()
      const name = unit.querySelector('.c-name')
      const range = document.createRange()
      range.selectNodeContents(name)
      const textOutside = [...range.getClientRects()].some((rect) => (
        rect.right > clip.right + 0.5 || rect.left < clip.left - 0.5
        || rect.bottom > clip.bottom + 0.5 || rect.top < clip.top - 0.5
        || rect.right > plate.right + 1 || rect.left < plate.left - 1
      ))
      const next = all[index + 1]?.querySelector('.sprite-wrap')?.getBoundingClientRect()
      const overlapX = next ? Math.min(plate.right, next.right) - Math.max(plate.left, next.left) : 0
      const overlapY = next ? Math.min(plate.bottom, next.bottom) - Math.max(plate.top, next.top) : 0
      const ownY = Math.min(plate.bottom, sprite.bottom) - Math.max(plate.top, sprite.top)
      return {
        name: name.textContent,
        sprite: { w: sprite.width, h: sprite.height },
        platePastRight: plate.right - clip.right,
        platePastBottom: plate.bottom - clip.bottom,
        platePastLeft: clip.left - plate.left,
        nextSpriteOverlap: overlapX > 0.5 && overlapY > 0.5 ? overlapX : 0,
        ownSpriteOverlap: ownY > 0.5 ? ownY : 0,
        textOutside,
        nameOverflows: name.scrollWidth > name.clientWidth + 1 || name.scrollHeight > name.clientHeight + 3,
      }
    })
    const plate = getComputedStyle(document.querySelector('.party-row .plate'))
    const command = document.querySelector('.command')
    const commandStyle = command ? getComputedStyle(command) : null
    return {
      party: rows('.party-row .arena-unit'),
      enemies: rows('.enemies-row .arena-unit'),
      docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      plateTransform: plate.transform,
      commandTransform: commandStyle?.transform ?? null,
      commandStyle: commandStyle?.fontStyle ?? null,
      spriteMaxWidth: getComputedStyle(document.querySelector('.party-row .sprite-wrap')).maxWidth,
      container: arenaStyle.containerType,
    }
  })
}

describe('party plates stay inside their columns', () => {
  let server
  let browser
  let port

  beforeAll(async () => {
    port = await freePort()
    let log = ''
    server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'], {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const onData = (chunk) => { log = (log + chunk.toString()).slice(-2000) }
    server.stdout?.on('data', onData)
    server.stderr?.on('data', onData)
    const { chromium } = await import('playwright')
    browser = await chromium.launch({ headless: true })
    try {
      await waitForServer(`http://127.0.0.1:${port}/`, server)
    } catch (error) {
      throw new Error(`${error.message}\n${log}`)
    }
  }, 30000)

  afterAll(async () => {
    await browser?.close()
    server?.kill('SIGTERM')
  })

  it('measures real React card renders for an action effect and its expiry', async () => {
    const page = await browser.newPage({ viewport: { width: 430, height: 932 } })
    try {
      await page.goto(`http://127.0.0.1:${port}/?perf=42`, { waitUntil: 'networkidle' })
      // Pass a browser-side expression so Vitest's SSR transform cannot rewrite import().
      const counts = await page.evaluate("import('/scripts/fixtures/arena-render-harness.tsx').then(module => module.measureArenaRenders())")
      expect(counts.control).toEqual({ mount: 6, appear: 6, expire: 6 })
      expect(counts.optimised).toEqual({ mount: 6, appear: 2, expire: 2 })
    } finally {
      await page.close()
    }
  }, 20000)

  it.each(DESKTOP)('fits every party plate at %ix%i', async (width, height) => {
    const page = await browser.newPage({ viewport: { width, height } })
    try {
      await page.goto(`http://127.0.0.1:${port}/?perf=42`, { waitUntil: 'networkidle' })
      await page.waitForSelector('.party-row .plate')
      const box = await geometry(page)
      expect(box.docOverflow).toBeLessThanOrEqual(1)
      expect(box.container).toBe('size')
      expect(box.plateTransform).not.toBe('none')
      expect(box.commandStyle).toBe('italic')
      expect(box.commandTransform).not.toBe('none')
      expect(box.party.map((unit) => unit.name)).toEqual(NAMES)
      for (const unit of box.party) {
        expect(unit.platePastRight).toBeLessThanOrEqual(0.5)
        expect(unit.platePastBottom).toBeLessThanOrEqual(0.5)
        expect(unit.platePastLeft).toBeLessThanOrEqual(0.5)
        expect(unit.nextSpriteOverlap).toBe(0)
        expect(unit.ownSpriteOverlap).toBe(0)
        expect(unit.textOutside).toBe(false)
        expect(unit.nameOverflows).toBe(false)
        expect(unit.sprite.h).toBeGreaterThanOrEqual(100)
        expect(unit.sprite.w).toBeGreaterThanOrEqual(88)
      }
      for (const unit of box.enemies) {
        expect(unit.platePastRight).toBeLessThanOrEqual(0.5)
        expect(unit.platePastBottom).toBeLessThanOrEqual(0.5)
        expect(unit.nextSpriteOverlap).toBe(0)
      }
      if (width >= 1920 && height >= 1080) expect(box.party[0].sprite.h).toBeGreaterThanOrEqual(200)
      if (width >= 2560 && height >= 1440) expect(box.party[0].sprite.h).toBeGreaterThanOrEqual(210)
      if (width >= 1440 && height >= 900) expect(box.party[0].sprite.h).toBeGreaterThanOrEqual(130)
    } finally {
      await page.close()
    }
  }, 20000)

  it('keeps the phone battle layout', async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    try {
      await page.goto(`http://127.0.0.1:${port}/?perf=42`, { waitUntil: 'networkidle' })
      await page.waitForSelector('.party-row .plate')
      const box = await geometry(page)
      expect(box.docOverflow).toBeLessThanOrEqual(1)
      expect(box.container).toBe('normal')
      expect(box.spriteMaxWidth).toBe('92px')
      expect(box.plateTransform).not.toBe('none')
      expect(box.party.map((unit) => unit.name)).toEqual(NAMES)
      for (const unit of box.party) {
        expect(unit.platePastRight).toBeLessThanOrEqual(0.5)
        expect(unit.platePastBottom).toBeLessThanOrEqual(0.5)
      }
    } finally {
      await page.close()
    }
  }, 20000)

  it.each(['persona-3', 'persona-4'])('keeps %s plates unskewed and commands italic', async (theme) => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    try {
      await page.addInitScript((id) => localStorage.setItem('one-more:theme', id), theme)
      await page.goto(`http://127.0.0.1:${port}/?perf=42`, { waitUntil: 'networkidle' })
      await page.waitForSelector('.party-row .plate')
      const box = await geometry(page)
      expect(box.plateTransform).toBe('none')
      expect(box.commandStyle).toBe('italic')
      expect(box.commandTransform).toBe('none')
      for (const unit of box.party) {
        expect(unit.platePastRight).toBeLessThanOrEqual(0.5)
        expect(unit.platePastBottom).toBeLessThanOrEqual(0.5)
        expect(unit.nextSpriteOverlap).toBe(0)
        expect(unit.textOutside).toBe(false)
      }
    } finally {
      await page.close()
    }
  }, 20000)
})
