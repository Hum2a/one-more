export function indexBlock(source: string): string
export function nullSlotCount(source: string): number
export function shippedArtStatus(source: string): { empty: number; filled: number }
export function quotedArtPaths(source: string): string[]
export function missingArtFiles(paths: string[], fileExists: (relativePath: string) => boolean): string[]
export function isRegularFile(absolutePath: string): boolean
