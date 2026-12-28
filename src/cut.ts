// Cleaning up a cut-out: keep the thing, drop the crumbs, fill the pinholes, soften the edge.
export type Mask = { w: number; h: number; a: Uint8Array }   // a: 0 or 1 per pixel

/** Labels touching regions of `want` (0 or 1). Returns the label map and each region's size. */
function regions(m: Mask, want: 0 | 1): { label: Int32Array; size: number[] } {
  const { w, h, a } = m, label = new Int32Array(w * h).fill(-1), size: number[] = [], stack: number[] = []
  for (let s = 0; s < w * h; s++) {
    if (a[s] !== want || label[s] >= 0) continue
    const id = size.length; size.push(0); label[s] = id; stack.push(s)
    while (stack.length) {
      const p = stack.pop()!, x = p % w, y = (p / w) | 0; size[id]++
      if (x > 0 && a[p - 1] === want && label[p - 1] < 0) { label[p - 1] = id; stack.push(p - 1) }
      if (x < w - 1 && a[p + 1] === want && label[p + 1] < 0) { label[p + 1] = id; stack.push(p + 1) }
      if (y > 0 && a[p - w] === want && label[p - w] < 0) { label[p - w] = id; stack.push(p - w) }
      if (y < h - 1 && a[p + w] === want && label[p + w] < 0) { label[p + w] = id; stack.push(p + w) }
    }
  }
  return { label, size }
}

/** `on` is a point known to be on the thing (between its eyes), in mask pixels. Null when the cut is no use. */
export function clean(m: Mask, on: { x: number; y: number }): Mask | null {
  const { w, h } = m, out = new Uint8Array(m.a)
  const r = regions({ w, h, a: out }, 1)
  if (!r.size.length) return null
  const biggest = r.size.indexOf(Math.max(...r.size)), at = r.label[Math.min(h - 1, Math.max(0, Math.round(on.y))) * w + Math.min(w - 1, Math.max(0, Math.round(on.x)))]
  const keep = new Set([biggest]); if (at >= 0) keep.add(at)
  r.size.forEach((n, i) => { if (n > r.size[biggest] * 0.35) keep.add(i) })
  for (let p = 0; p < w * h; p++) if (out[p] && !keep.has(r.label[p])) out[p] = 0
  const holes = regions({ w, h, a: out }, 0), edge = new Set<number>()
  for (let x = 0; x < w; x++) { edge.add(holes.label[x]); edge.add(holes.label[(h - 1) * w + x]) }
  for (let y = 0; y < h; y++) { edge.add(holes.label[y * w]); edge.add(holes.label[y * w + w - 1]) }
  for (let p = 0; p < w * h; p++) { const l = holes.label[p]; if (l >= 0 && !edge.has(l) && holes.size[l] < w * h * 0.02) out[p] = 1 }
  let area = 0; for (let p = 0; p < w * h; p++) area += out[p]
  return area < w * h * 0.12 ? null : { w, h, a: out }
}

/** A soft edge: blur the mask a little and use it as alpha, 0 to 255. */
export function soften(m: Mask, radius = 1): Uint8Array {
  const { w, h, a } = m, tmp = new Float32Array(w * h), out = new Uint8Array(w * h), n = radius * 2 + 1
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let k = -radius; k <= radius; k++) s += a[y * w + Math.min(w - 1, Math.max(0, x + k))]; tmp[y * w + x] = s / n }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let k = -radius; k <= radius; k++) s += tmp[Math.min(h - 1, Math.max(0, y + k)) * w + x]; out[y * w + x] = Math.round((s / n) * 255) }
  return out
}

/** Which of the model's three guesses to trust: sure, about the right size, and holding the spot between the eyes. */
export function pick(scores: ArrayLike<number>, areas: number[], holds: boolean[]): number {
  let best = 0, top = -9
  for (let i = 0; i < areas.length; i++) {
    const s = scores[i] + (holds[i] ? 0.4 : 0) - (areas[i] < 0.18 ? 0.5 : 0) - (areas[i] > 1.15 ? 0.6 : 0) + Math.min(areas[i], 0.8) * 0.12
    if (s > top) { top = s; best = i }
  }
  return best
}

/** Paints over the hole a thing leaves, by growing the colours around it inward. Pixels are RGBA. */
export function fillHole(px: Uint8ClampedArray, w: number, h: number, hole: Uint8Array): void {
  const done = new Uint8Array(w * h); let front: number[] = []
  for (let p = 0; p < w * h; p++) done[p] = hole[p] ? 0 : 1
  const near = (p: number) => { const x = p % w, y = (p / w) | 0, o: number[] = []; if (x > 0) o.push(p - 1); if (x < w - 1) o.push(p + 1); if (y > 0) o.push(p - w); if (y < h - 1) o.push(p + w); return o }
  for (let p = 0; p < w * h; p++) if (!done[p] && near(p).some(q => done[q])) front.push(p)
  while (front.length) {
    const next = new Set<number>()
    for (const p of front) {
      let r = 0, g = 0, b = 0, n = 0; const x = p % w, y = (p / w) | 0
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (done[q] !== 1) continue; r += px[q * 4]; g += px[q * 4 + 1]; b += px[q * 4 + 2]; n++ }
      if (n) { px[p * 4] = r / n; px[p * 4 + 1] = g / n; px[p * 4 + 2] = b / n; px[p * 4 + 3] = 255 }
    }
    for (const p of front) done[p] = 1
    for (const p of front) for (const q of near(p)) if (!done[q]) next.add(q)
    front = [...next]
  }
}

type Placed = { x0: number; y0: number; w: number; h: number; a: Uint8Array }
/**
 * Two things may both claim the pixels where they overlap. On a table the one whose foot is lower in the photo stands in front,
 * so it keeps them, unless that would eat most of the one behind. Returns the things that lost pixels.
 */
export function share(list: Placed[]): Set<Placed> {
  const lost = new Set<Placed>()
  for (const back of list) for (const front of list) {
    if (front === back || front.y0 + front.h <= back.y0 + back.h) continue
    const both: number[] = []; let mine = 0
    for (let y = 0; y < back.h; y++) for (let x = 0; x < back.w; x++) {
      const p = y * back.w + x; if (!back.a[p]) continue
      mine++; const X = x + back.x0 - front.x0, Y = y + back.y0 - front.y0
      if (X >= 0 && Y >= 0 && X < front.w && Y < front.h && front.a[Y * front.w + X]) both.push(p)
    }
    if (both.length && both.length < mine * 0.5) { for (const p of both) back.a[p] = 0; lost.add(back) }
  }
  return lost
}
