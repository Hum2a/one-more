export const MAX_ZIP_ENTRIES: number
export const MAX_UNCOMPRESSED_BYTES: number
export function normalizeName(value: string | null | undefined): string
export function assertZipBounds(zipPath: string): unknown[]
export function listImageFiles(dir: string): string[]
export function scoreStillPath(filePath: string, hintName?: string): number
export function pickStillFromFiles(files: string[], hintName?: string): string | null
export function pickStillFile(root: string, hintName?: string): string | null
export function extractModelZip(zipPath: string, destDir: string): string
export function stillFromModelZip(zipPath: string, destDir: string, hintName?: string): string | null
export function stillCandidatesFromModelZip(zipPath: string, destDir: string, hintName?: string): string[]
