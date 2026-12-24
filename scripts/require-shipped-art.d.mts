export function indexBlock(source: string): string
export function nullSlotCount(source: string): number
export function shippedArtStatus(source: string): { empty: number; filled: number }
export function quotedArtPaths(source: string): string[]
export function quotedOptionalPaths(source: string): string[]
export function quotedPathsIn(block: string): string[]
export function namedIndexBlock(source: string, startMarker: string, endMarker: string, label?: string): string
export function optionalIndexBlocks(source: string): { label: string; block: string }[]
export function missingArtFiles(paths: string[], fileExists: (relativePath: string) => boolean): string[]
export function isRegularFile(absolutePath: string): boolean
