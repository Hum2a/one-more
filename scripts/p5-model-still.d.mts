export function normalizeName(value: string | null | undefined): string
export function listImageFiles(dir: string): string[]
export function scoreStillPath(filePath: string, hintName?: string): number
export function pickStillFromFiles(files: string[], hintName?: string): string | null
export function pickStillFile(root: string, hintName?: string): string | null
export function extractModelZip(zipPath: string, destDir: string): string
export function stillFromModelZip(zipPath: string, destDir: string, hintName?: string): string | null
export function stillCandidatesFromModelZip(zipPath: string, destDir: string, hintName?: string): string[]
