import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('pointer stylesheet', () => {
  it('gates hover on the same query as FINE_POINTER_QUERY and skips disabled controls', () => {
    const css = readFileSync(new URL('../src/styles/pointer.css', import.meta.url), 'utf8')
    const layout = readFileSync(new URL('../src/lib/useLayout.ts', import.meta.url), 'utf8')
    const query = layout.match(/FINE_POINTER_QUERY = '([^']+)'/)?.[1]
    expect(query).toBe('(hover: hover) and (pointer: fine)')
    expect(css).toContain(`@media ${query}`)
    expect(css).toContain(':hover:not(:disabled)')
    for (const selector of ['.command', '.skill-row', '.mode-card', '.team-card', '.theme-card', '.shop-item', '.stock-card', '.difficulty button', '.ghost-btn', '.start-button', '.negotiate-targets button', '.arena-unit']) {
      expect(css).toContain(selector)
    }
  })
})
