import { describe, expect, it } from 'vitest'
import { LAYOUT_BREAKPOINTS, LAYOUT_QUERIES, layoutFromWidth, readLayout, showKeyHints, watchLayout } from './useLayout'

function mediaFor(width: number) {
  const listeners = new Set<() => void>()
  let current = width
  const matchMedia = (query: string) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1])
    return {
      get matches() { return current >= min },
      addEventListener: (_type: 'change', listener: () => void) => { listeners.add(listener) },
      removeEventListener: (_type: 'change', listener: () => void) => { listeners.delete(listener) },
    }
  }
  return {
    matchMedia,
    setWidth(next: number) {
      current = next
      for (const listener of listeners) listener()
    },
    listenerCount: () => listeners.size,
  }
}

describe('layout breakpoints', () => {
  it('names phone, tablet, desktop and wide at the documented edges', () => {
    expect(layoutFromWidth(320)).toBe('phone')
    expect(layoutFromWidth(LAYOUT_BREAKPOINTS.phoneMax)).toBe('phone')
    expect(layoutFromWidth(LAYOUT_BREAKPOINTS.tabletMin)).toBe('tablet')
    expect(layoutFromWidth(LAYOUT_BREAKPOINTS.tabletMax)).toBe('tablet')
    expect(layoutFromWidth(LAYOUT_BREAKPOINTS.desktopMin)).toBe('desktop')
    expect(layoutFromWidth(LAYOUT_BREAKPOINTS.wideMin - 1)).toBe('desktop')
    expect(layoutFromWidth(LAYOUT_BREAKPOINTS.wideMin)).toBe('wide')
    expect(layoutFromWidth(2560)).toBe('wide')
  })

  it('reads matchMedia queries and updates when they change', () => {
    const media = mediaFor(390)
    const seen: string[] = []
    const stop = watchLayout(media.matchMedia, (layout) => { seen.push(layout) })
    expect(seen).toEqual(['phone'])
    expect(readLayout(media.matchMedia)).toBe('phone')
    expect(media.matchMedia(LAYOUT_QUERIES.tablet).matches).toBe(false)

    media.setWidth(800)
    expect(seen.at(-1)).toBe('tablet')
    media.setWidth(1024)
    expect(seen.at(-1)).toBe('desktop')
    media.setWidth(1440)
    expect(seen.at(-1)).toBe('wide')

    stop()
    expect(media.listenerCount()).toBe(0)
    media.setWidth(400)
    expect(seen.at(-1)).toBe('wide')
  })

  it('shows key hints on desktop, wide, or a fine pointer', () => {
    expect(showKeyHints('phone', false)).toBe(false)
    expect(showKeyHints('tablet', false)).toBe(false)
    expect(showKeyHints('phone', true)).toBe(true)
    expect(showKeyHints('tablet', true)).toBe(true)
    expect(showKeyHints('desktop', false)).toBe(true)
    expect(showKeyHints('wide', false)).toBe(true)
  })
})
