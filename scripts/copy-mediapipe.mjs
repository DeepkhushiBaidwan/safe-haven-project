// Copies MediaPipe's WebAssembly runtime into public/ so face tracking is served
// from our own site (no requests to Google's CDN). Runs before dev and build.
import { cpSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const from = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm')
const to = join(root, 'public', 'mediapipe', 'wasm')

mkdirSync(to, { recursive: true })
cpSync(from, to, { recursive: true })
console.log('Copied MediaPipe wasm → public/mediapipe/wasm')
