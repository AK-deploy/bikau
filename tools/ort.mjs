// Copies the ONNX runtime out of node_modules so the cut-outs never wait on somebody else's server.
import fs from 'fs'
import { createRequire } from 'module'
import path from 'path'
const near = createRequire(fs.realpathSync(createRequire(import.meta.url).resolve('@huggingface/transformers')))
const dist = path.dirname(near.resolve('onnxruntime-web'))
fs.mkdirSync('public/ort', { recursive: true })
for (const f of ['ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm']) fs.copyFileSync(path.join(dist, f), path.join('public/ort', f))
