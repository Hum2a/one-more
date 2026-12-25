#!/usr/bin/env node
/**
 * Scripted seeded battle in headless Chromium.
 * Writes perf-report.json (gitignored). Exceeding a budget does not fail
 * the process — the report is a baseline, not a gate.
 *
 * Usage: npm run perf
 */

import { spawn } from 'node:child_process'
import { gzipSync } from 'node:zlib'
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BUDGETS, REPORT_SCHEMA_VERSION, compareToBudgets, fpsFromFrameTimes, round, summarize } from './perf-report.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const SEED = 42
const PORT = 4179
const OUT = join(root, 'perf-report.json')

function bytesIn(dir, ext) {
  if (!existsSync(dir)) return 0
  let total = 0
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    const stat = statSync(path)
    if (stat.isDirectory()) total += bytesIn(path, ext)
    else if (name.endsWith(ext)) total += stat.size
  }
  return total
}

function gzipBytes(dir, ext) {
  if (!existsSync(dir)) return 0
  let total = 0
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    const stat = statSync(path)
    if (stat.isDirectory()) total += gzipBytes(path, ext)
    else if (name.endsWith(ext)) total += gzipSync(readFileSync(path)).length
  }
  return total
}

function firstLoad() {
  const assets = join(root, 'dist', 'assets')
  const html = existsSync(join(root, 'dist', 'index.html')) ? statSync(join(root, 'dist', 'index.html')).size : 0
  return {
    htmlBytes: html,
    jsBytes: bytesIn(assets, '.js'),
    cssBytes: bytesIn(assets, '.css'),
    jsGzipBytes: gzipBytes(assets, '.js'),
    cssGzipBytes: gzipBytes(assets, '.css'),
  }
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, stdio: 'inherit' })
    child.on('exit', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`${command} ${args.join(' ')} exited ${code}`))
    })
  })
}

async function ensureDist() {
  if (existsSync(join(root, 'dist', 'index.html'))) return
  await run('node', ['scripts/p5-assets.mjs', '--allow-missing'])
  await run('npx', ['tsc', '-b'])
  await run('npx', ['vite', 'build'])
}

function waitForServer(url) {
  const started = Date.now()
  return new Promise((resolve, reject) => {
    const tick = async () => {
      try {
        const response = await fetch(url)
        if (response.ok) {
          resolve()
          return
        }
      } catch {
        /* preview still booting */
      }
      if (Date.now() - started > 20000) {
        reject(new Error('vite preview did not start'))
        return
      }
      setTimeout(tick, 200)
    }
    tick()
  })
}

const PROBE = () => {
  const probe = {
    frames: [],
    longTasks: [],
    inputSamples: [],
    eventDurations: [],
    lcp: 0,
    cls: 0,
  }
  window.__oneMorePerfProbe = probe
  let last = 0
  const onFrame = (now) => {
    if (last) probe.frames.push(now - last)
    last = now
    requestAnimationFrame(onFrame)
  }
  requestAnimationFrame(onFrame)
  const watch = (type, options, onEntry) => {
    try {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) onEntry(entry)
      })
      observer.observe({ type, buffered: true, ...options })
    } catch {
      /* this Chromium build may omit the entry type */
    }
  }
  watch('longtask', {}, (entry) => probe.longTasks.push(entry.duration))
  watch('largest-contentful-paint', {}, (entry) => { probe.lcp = entry.startTime })
  watch('layout-shift', {}, (entry) => { if (!entry.hadRecentInput) probe.cls += entry.value })
  watch('event', { durationThreshold: 16 }, (entry) => probe.eventDurations.push(entry.duration))
  addEventListener('pointerdown', () => {
    const started = performance.now()
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        probe.inputSamples.push(performance.now() - started)
      })
    })
  }, true)
}

async function playBattle(page, query = '') {
  await page.goto(`http://127.0.0.1:${PORT}/?perf=${SEED}${query}`, { waitUntil: 'load' })
  await page.waitForSelector('main.battle[data-phase]', { timeout: 15000 })
  const steps = []
  const deadline = Date.now() + 75000
  while (Date.now() < deadline && steps.length < 8) {
    const phase = await page.locator('main.battle').getAttribute('data-phase')
    if (phase === 'won' || phase === 'lost' || phase === 'escaped') break
    if (phase === 'holdup') {
      await page.getByRole('button', { name: 'All-Out Attack!' }).click()
      steps.push('all-out')
      await page.waitForTimeout(400)
      continue
    }
    if (phase === 'player') {
      const attack = page.getByRole('button', { name: 'Attack', exact: true })
      if (await attack.isEnabled()) {
        await attack.click()
        const target = page.locator('.arena-unit.enemy.targetable').first()
        await target.click({ timeout: 4000 })
        steps.push('attack')
      }
    }
    await page.waitForTimeout(200)
  }
  const phase = await page.locator('main.battle').getAttribute('data-phase')
  const rounds = await page.locator('.battle-title span').first().textContent()
  return { phase, rounds, steps }
}

// Targeted measurements supplement (never replace) the existing seeded baseline.
async function frameWindow(page, action) {
  await page.evaluate(() => {
    window.__oneMorePerfProbe.frames.length = 0
    window.__oneMorePerfProbe.longTasks.length = 0
  })
  await action()
  const sample = await page.evaluate(() => ({
    frames: window.__oneMorePerfProbe.frames,
    longTasks: window.__oneMorePerfProbe.longTasks,
  }))
  const frameTimeMs = summarize(sample.frames)
  return {
    frameTimeMs, fpsMean: fpsFromFrameTimes(frameTimeMs),
    frameBudgetMet: frameTimeMs.p95 === null ? null : frameTimeMs.p95 <= BUDGETS.frameTimeP95Ms,
    longTasks: sample.longTasks.length,
  }
}

async function targetedPerformance(browser) {
  const results = {}
  const page = await browser.newPage({ viewport: { width: 430, height: 932 }, reducedMotion: 'no-preference' })
  await page.addInitScript(PROBE)
  try {
    // The actual game engine with seed 25 has three wind-weak enemies.
    // Mona's Magaru knocks down all three, reaching Hold Up via normal UI.
    await page.goto(`http://127.0.0.1:${PORT}/?perf=25`, { waitUntil: 'load' })
    await page.locator('[data-kbd-command="persona"]').click()
    await page.locator('[data-choice-id="magaru"]').click()
    await page.waitForSelector('main.battle[data-phase="holdup"]')
    results.allOut = await frameWindow(page, async () => {
      await page.locator('[data-kbd-command="all-out"]').click()
      await page.waitForSelector('.arena.all-out-rush')
      await page.waitForSelector('.arena.all-out-rush', { state: 'detached' })
    })
    results.allOut.endingScene = await page.locator('.scene-host').getAttribute('data-scene')
    results.allOut.seed = 25
    results.allOut.actions = ['magaru', 'all-out']
  } catch (error) {
    results.allOut = { error: String(error.message).slice(0, 400) }
  }
  try {
    await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' })
    async function transition(name, click, scene) {
      const sample = await frameWindow(page, async () => {
        await click()
        await page.waitForSelector(`.scene-host[data-scene="${scene}"] .scene-content[inert]`)
        await page.waitForSelector(`.scene-host[data-scene="${scene}"] .scene-content:not([inert])`)
      })
      return { name, ...sample }
    }
    const scenes = []
    scenes.push(await transition('home → shop', () => page.getByRole('button', { name: 'Shop', exact: true }).click(), 'shop'))
    scenes.push(await transition('shop → home', () => page.locator('.shop-screen .battle-head button').click(), 'home'))
    scenes.push(await transition('home → preview', () => page.locator('.start-button').click(), 'preview'))
    scenes.push(await transition('preview → battle', () => page.locator('.start-button').click(), 'battle'))
    results.sceneTransitions = scenes
  } catch (error) {
    results.sceneTransitions = { error: String(error.message).slice(0, 400) }
  } finally { await page.close() }
  return results
}

async function main() {
  await ensureDist()
  const load = firstLoad()
  const preview = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    cwd: root,
    stdio: 'inherit',
  })
  let chromium
  try {
    const playwright = await import('playwright')
    chromium = playwright.chromium
  } catch {
    preview.kill('SIGTERM')
    console.error('playwright is not installed. Run npm ci so the perf harness can launch Chromium.')
    process.exitCode = 1
    return
  }
  try {
    await waitForServer(`http://127.0.0.1:${PORT}/`)
    const browser = await chromium.launch({ headless: true })
    const page = await browser.newPage({ viewport: { width: 430, height: 932 } })
    await page.addInitScript(PROBE)
    const battle = await playBattle(page)
    await page.waitForTimeout(300)
    const probe = await page.evaluate(() => {
      const data = window.__oneMorePerfProbe
      const nav = performance.getEntriesByType('navigation')[0]
      const fcp = performance.getEntriesByName('first-contentful-paint')[0]
      const memory = performance.memory
      return {
        frames: data?.frames ?? [],
        longTasks: data?.longTasks ?? [],
        inputSamples: data?.inputSamples ?? [],
        eventDurations: data?.eventDurations ?? [],
        lcp: data?.lcp ?? null,
        cls: data?.cls ?? null,
        ttfb: nav ? nav.responseStart : null,
        fcp: fcp ? fcp.startTime : null,
        heap: memory ? { usedBytes: memory.usedJSHeapSize, totalBytes: memory.totalJSHeapSize } : null,
      }
    })
    await page.close()
    const targeted = await targetedPerformance(browser)
    const lowPage = await browser.newPage({ viewport: { width: 430, height: 932 } })
    await lowPage.addInitScript(PROBE)
    let lowTier
    try {
      const lowBattle = await playBattle(lowPage, '&quality=low')
      const resolved = await lowPage.locator('html').getAttribute('data-quality')
      const sample = await lowPage.evaluate(() => ({
        frames: window.__oneMorePerfProbe.frames,
        longTasks: window.__oneMorePerfProbe.longTasks,
        input: window.__oneMorePerfProbe.inputSamples,
      }))
      const frames = summarize(sample.frames)
      lowTier = {
        explicitQuality: resolved,
        steps: lowBattle.steps,
        frameTimeMs: frames,
        fpsMean: fpsFromFrameTimes(frames),
        frameBudgetMet: resolved === 'low' && frames.p95 !== null && frames.p95 <= BUDGETS.frameTimeP95Ms,
        inputToPaintMs: summarize(sample.input),
        longTasks: sample.longTasks.length,
      }
    } catch (error) { lowTier = { error: String(error.message).slice(0, 400) } }
    await lowPage.close()
    await browser.close()

    const frameTime = summarize(probe.frames)
    const inputToPaint = summarize(probe.inputSamples)
    const longTaskMs = probe.longTasks.reduce((total, value) => total + value, 0)
    const measured = {
      frameTimeP95Ms: frameTime.p95,
      inputToPaintP95Ms: inputToPaint.p95,
      lcpMs: probe.lcp,
      cls: probe.cls,
      firstLoadJsGzipBytes: load.jsGzipBytes,
    }
    const report = {
      schemaVersion: REPORT_SCHEMA_VERSION,
      generatedBy: 'npm run perf',
      note: 'Headless desktop Chromium is the lab proxy. The 60 fps budget is the mid-range phone target. Numbers are not a CI gate.',
      scenario: {
        seed: SEED,
        mode: 'quick',
        difficulty: 'normal',
        party: ['joker', 'skull', 'panther', 'mona'],
        viewport: { width: 430, height: 932 },
        script: 'Attack the first living enemy, or All-Out Attack on a Hold Up.',
        steps: battle.steps,
      },
      targeted: { ...targeted, lowTier },
      budgets: BUDGETS,
      withinBudget: compareToBudgets(measured),
      webVitals: {
        ttfbMs: round(probe.ttfb),
        fcpMs: round(probe.fcp),
        lcpMs: round(probe.lcp),
        cls: round(probe.cls, 4),
        eventDurationP95Ms: summarize(probe.eventDurations).p95,
      },
      frames: {
        fpsMean: fpsFromFrameTimes(frameTime),
        frameTimeMs: frameTime,
        longTasks: {
          count: probe.longTasks.length,
          totalMs: round(longTaskMs),
          maxMs: probe.longTasks.length ? round(Math.max(...probe.longTasks)) : null,
        },
      },
      inputToPaintMs: inputToPaint,
      jsHeap: probe.heap,
      firstLoad: load,
      battle: { phase: battle.phase, title: battle.rounds },
    }
    writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`)
    console.log(`Wrote ${OUT}`)
  } finally {
    preview.kill('SIGTERM')
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
