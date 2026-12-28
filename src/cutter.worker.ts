import { AutoProcessor, env, RawImage, SamModel } from '@huggingface/transformers'
import { clean, pick, share, soften } from './cut'

// SlimSAM runs on the owner's own device. The photo is not sent anywhere for this.
env.allowLocalModels = true
env.allowRemoteModels = false
env.localModelPath = '/models/'
env.backends.onnx.wasm!.wasmPaths = self.location.origin + '/ort/'
const ID = 'slimsam'

export type CutJob = { photo: Blob; things: { id: string; box: { x0: number; y0: number; x1: number; y1: number }; mid: { x: number; y: number }; mouth: { x: number; y: number } }[] }

self.onmessage = async (e: MessageEvent<CutJob>) => {
  try {
    const [model, proc] = await Promise.all([SamModel.from_pretrained(ID, { dtype: 'q8' }), AutoProcessor.from_pretrained(ID)])
    const img = (await RawImage.fromBlob(e.data.photo)).rgb()
    // The library's types do not cover SAM's prompt arguments.
    const process = proc as unknown as { (i: RawImage, o?: object): Promise<Record<string, unknown>>; post_process_masks(a: unknown, b: unknown, c: unknown): Promise<{ data: Uint8Array; dims: number[] }[]> }
    const sam = model as unknown as { (i: object): Promise<{ pred_masks: unknown; iou_scores: { data: Float32Array } }>; get_image_embeddings(i: object): Promise<object> }
    const seen = await sam.get_image_embeddings(await process(img))
    const found: { t: CutJob['things'][number]; x0: number; y0: number; w: number; h: number; a: Uint8Array }[] = []
    for (const t of e.data.things) {
      const b = t.box
      const inp = await process(img, { input_points: [[[[b.x0, b.y0], [b.x1, b.y1], [t.mid.x, t.mid.y], [t.mouth.x, t.mouth.y]]]], input_labels: [[[2, 3, 1, 1]]] })
      const out = await sam({ ...seen, input_points: inp.input_points, input_labels: inp.input_labels })
      const [m] = await process.post_process_masks(out.pred_masks, inp.original_sizes, inp.reshaped_input_sizes)
      const x0 = Math.floor(b.x0), y0 = Math.floor(b.y0), w = Math.ceil(b.x1) - x0, h = Math.ceil(b.y1) - y0, n = m.dims[1], W = m.dims[3], H = m.dims[2]
      const cuts = Array.from({ length: n }, (_, k) => {
        const a = new Uint8Array(w * h); let on = 0
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (y + y0 < H && x + x0 < W && m.data[(k * H + y + y0) * W + x + x0]) { a[y * w + x] = 1; on++ }
        return { a, share: on / (w * h), holds: !!a[Math.min(h - 1, Math.max(0, Math.round(t.mid.y - y0))) * w + Math.min(w - 1, Math.max(0, Math.round(t.mid.x - x0)))] }
      })
      found.push({ t, x0, y0, w, h, a: cuts[pick(out.iou_scores.data, cuts.map(c => c.share), cuts.map(c => c.holds))].a })
    }
    share(found)
    for (const { t, x0, y0, w, h, a } of found) {
      const mask = clean({ w, h, a }, { x: t.mid.x - x0, y: t.mid.y - y0 })
      if (!mask) { self.postMessage({ id: t.id, png: null }); continue }
      const alpha = soften(mask), c = new OffscreenCanvas(w, h), g = c.getContext('2d')!, d = g.createImageData(w, h)
      for (let p = 0; p < w * h; p++) { d.data[p * 4] = d.data[p * 4 + 1] = d.data[p * 4 + 2] = 255; d.data[p * 4 + 3] = alpha[p] }
      g.putImageData(d, 0, 0)
      self.postMessage({ id: t.id, png: await c.convertToBlob({ type: 'image/png' }) })
    }
    self.postMessage({ done: true })
  } catch (err) { self.postMessage({ error: String(err) }) }
}
