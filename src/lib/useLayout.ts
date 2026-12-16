import { useEffect, useState } from 'react'

/**
 * Layout widths. The same pixel values are custom properties in
 * `src/styles.css` (`--layout-*`). Media queries cannot read those
 * properties, so both files state the numbers.
 *
 * phone ≤ 767 · tablet 768–1023 · desktop ≥ 1024 · wide ≥ 1440
 */
export const LAYOUT_BREAKPOINTS = {
  phoneMax: 767,
  tabletMin: 768,
  tabletMax: 1023,
  desktopMin: 1024,
  wideMin: 1440,
  phoneColumn: 430,
  contentMax: 1600,
} as const

export const LAYOUT_QUERIES = {
  tablet: `(min-width: ${LAYOUT_BREAKPOINTS.tabletMin}px)`,
  desktop: `(min-width: ${LAYOUT_BREAKPOINTS.desktopMin}px)`,
  wide: `(min-width: ${LAYOUT_BREAKPOINTS.wideMin}px)`,
} as const

export type LayoutName = 'phone' | 'tablet' | 'desktop' | 'wide'

export function layoutFromWidth(width: number): LayoutName {
  if (width >= LAYOUT_BREAKPOINTS.wideMin) return 'wide'
  if (width >= LAYOUT_BREAKPOINTS.desktopMin) return 'desktop'
  if (width >= LAYOUT_BREAKPOINTS.tabletMin) return 'tablet'
  return 'phone'
}

export function layoutFromMatches(matches: { tablet: boolean; desktop: boolean; wide: boolean }): LayoutName {
  if (matches.wide) return 'wide'
  if (matches.desktop) return 'desktop'
  if (matches.tablet) return 'tablet'
  return 'phone'
}

type QueryList = {
  matches: boolean
  addEventListener: (type: 'change', listener: () => void) => void
  removeEventListener: (type: 'change', listener: () => void) => void
}

export function readLayout(matchMedia: (query: string) => { matches: boolean }): LayoutName {
  return layoutFromMatches({
    tablet: matchMedia(LAYOUT_QUERIES.tablet).matches,
    desktop: matchMedia(LAYOUT_QUERIES.desktop).matches,
    wide: matchMedia(LAYOUT_QUERIES.wide).matches,
  })
}

/** Subscribe to the three breakpoint queries. Returns an unsubscribe. */
export function watchLayout(
  matchMedia: (query: string) => QueryList,
  onChange: (layout: LayoutName) => void,
): () => void {
  const lists = (Object.values(LAYOUT_QUERIES) as string[]).map((query) => matchMedia(query))
  const update = () => onChange(readLayout(matchMedia))
  for (const list of lists) list.addEventListener('change', update)
  update()
  return () => {
    for (const list of lists) list.removeEventListener('change', update)
  }
}

/** Current layout from `window.matchMedia`. Phone until the browser is available. */
export function useLayout(): LayoutName {
  const [layout, setLayout] = useState<LayoutName>('phone')
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    return watchLayout((query) => window.matchMedia(query), setLayout)
  }, [])
  return layout
}

/** Key badges are for a desktop window or any fine pointer (mouse, trackpad). Touch stays bare. */
export function showKeyHints(layout: LayoutName, pointerFine: boolean): boolean {
  return layout === 'desktop' || layout === 'wide' || pointerFine
}

export function useShowKeyHints(): boolean {
  const layout = useLayout()
  const [pointerFine, setPointerFine] = useState(false)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const list = window.matchMedia('(pointer: fine)')
    const update = () => setPointerFine(list.matches)
    update()
    list.addEventListener('change', update)
    return () => list.removeEventListener('change', update)
  }, [])
  return showKeyHints(layout, pointerFine)
}
