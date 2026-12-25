#!/usr/bin/env node
import { readdirSync, readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const files = readdirSync('dist/assets').filter((file) => file.endsWith('.js'))
const scene = files.find((file) => file.startsWith('sceneController-'))
const initial = files.find((file) => file.startsWith('index-'))
if (!scene || !initial) throw new Error('Missing expected JS chunks for 3D budget check')
for (const [file, limit] of [[initial, 200_000], [scene, 180_000]]) {
  const bytes = gzipSync(readFileSync(`dist/assets/${file}`)).length
  console.log(`${file}: ${bytes} gzip bytes (limit ${limit})`)
  if (bytes > limit) process.exitCode = 1
}
