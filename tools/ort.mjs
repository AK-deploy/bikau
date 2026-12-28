// Copies the ONNX runtime out of node_modules so the cut-outs never wait on somebody else's server.
// The binary is stored gzipped: Cloudflare Pages takes no file over 25 MiB, and a phone downloads a quarter of the bytes.
import fs from 'fs'
import { createRequire } from 'module'
import path from 'path'
import { gzipSync } from 'zlib'
const near = createRequire(fs.realpathSync(createRequire(import.meta.url).resolve('@huggingface/transformers')))
const dist = path.dirname(near.resolve('onnxruntime-web')), name = 'ort-wasm-simd-threaded.asyncify', out = 'public/ort'
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true })
fs.copyFileSync(path.join(dist, name + '.mjs'), path.join(out, name + '.mjs'))
fs.writeFileSync(path.join(out, 'ort.bin'), gzipSync(fs.readFileSync(path.join(dist, name + '.wasm')), { level: 9 }))
