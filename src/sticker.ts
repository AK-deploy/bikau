// Turns a photo and a mask into the parts of one thing: the lifted cut-out with its white die-cut edge, its shadow, and the bright gap it leaves.
import type { Box } from '../shared/faces'
import { fillHole } from './cut'

export type Parts = { cut: HTMLCanvasElement; shade: HTMLCanvasElement; ghost: HTMLCanvasElement; under: HTMLCanvasElement | null; pad: number; k: number; skin: string }
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }

export async function loadImage(src: string): Promise<HTMLImageElement> {
  const i = new Image(); i.crossOrigin = 'anonymous'; i.decoding = 'async'; i.src = src; await i.decode(); return i
}

/** The colour most of the thing has near its eyes, so its eyelids look like its own skin. */
export function skinOf(photo: HTMLImageElement, at: { x: number; y: number }, r: number, f: number): string {
  const c = canvas(16, 16), g = c.getContext('2d', { willReadFrequently: true })!
  const s = Math.max(20, r * 3); g.drawImage(photo, (at.x - s / 2) * f, (at.y - s / 2) * f, s * f, s * f, 0, 0, 16, 16)
  const d = g.getImageData(0, 0, 16, 16).data, px: number[][] = []
  for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2]])
  px.sort((a, z) => a[0] + a[1] + a[2] - z[0] - z[1] - z[2])
  const m = px[Math.floor(px.length * 0.62)], up = (n: number) => Math.round(Math.min(235, n * 1.06 + 14))
  return `rgb(${up(m[0])},${up(m[1])},${up(m[2])})`
}

/** `photo` may have more pixels than the photo space everything is measured in; `f` is how many more. */
export function makeParts(photo: HTMLImageElement, mask: HTMLImageElement | null, b: Box, eye: { x: number; y: number }, r: number, photoW: number): Parts {
  const f = photo.naturalWidth / photoW, w = b.x1 - b.x0, h = b.y1 - b.y0, edge = Math.max(3, Math.min(photoW * 0.006, Math.min(w, h) * 0.07)), pad = Math.ceil(edge * 5), k = Math.min(Math.max(1.2, f, 560 / Math.max(w, h)), 1300 / Math.max(w, h))
  const W = (w + pad * 2) * k, H = (h + pad * 2) * k
  const shape = canvas(W, H), s = shape.getContext('2d')!
  if (mask) {
    s.imageSmoothingQuality = 'high'; s.drawImage(mask, pad * k, pad * k, w * k, h * k)
    // The mask is as coarse as the photo Claude saw. Blown up, its soft edge is steepened again, so close-ups look cut with scissors.
    const m = s.getImageData(0, 0, shape.width, shape.height), steep = Math.max(1, k * 1.3); for (let i = 3; i < m.data.length; i += 4) m.data[i] = (m.data[i] - 128) * steep + 128; s.putImageData(m, 0, 0)
  }
  else { s.beginPath(); s.roundRect((pad + w * 0.02) * k, (pad + h * 0.02) * k, w * 0.96 * k, h * 0.96 * k, Math.min(w, h) * 0.22 * k); s.fill() }

  const tint = (color: string) => { const c = canvas(W, H), g = c.getContext('2d')!; g.drawImage(shape, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, W, H); return c }
  const grown = (c: HTMLCanvasElement, by: number) => { const o = canvas(W, H), g = o.getContext('2d')!; for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; g.drawImage(c, Math.cos(a) * by * k, Math.sin(a) * by * k) } g.drawImage(c, 0, 0); return o }

  const cut = canvas(W, H), g = cut.getContext('2d')!
  if (mask) {
    g.drawImage(grown(tint('#fffdf6'), edge), 0, 0)
    const body = canvas(W, H), q = body.getContext('2d')!
    q.drawImage(photo, (b.x0 - pad) * f, (b.y0 - pad) * f, (w + pad * 2) * f, (h + pad * 2) * f, 0, 0, W, H); q.globalCompositeOperation = 'destination-in'; q.drawImage(shape, 0, 0)
    g.drawImage(body, 0, 0)
  }
  const shade = canvas(W, H), d = shade.getContext('2d')!
  d.filter = `blur(${edge * 1.1 * k}px)`; d.drawImage(grown(tint('#0b0620'), edge * 0.7), 0, 0); d.filter = 'none'

  const ghost = canvas(W, H), p = ghost.getContext('2d')!
  p.drawImage(grown(tint('#fffdf6'), edge * 0.9), 0, 0); p.drawImage(tint('#ff2e88'), 0, 0)
  // What is behind it: nobody knows, so the colours around the gap are grown inwards. Without this the original peeps out from under its own cut-out.
  let under: HTMLCanvasElement | null = null
  if (mask) {
    const q = Math.min(1, 150 / Math.max(W, H)), lw = Math.max(8, Math.round(W * q)), lh = Math.max(8, Math.round(H * q)), small = canvas(lw, lh), u = small.getContext('2d', { willReadFrequently: true })!, wide = grown(tint('#000'), edge * 1.5)
    u.drawImage(wide, 0, 0, lw, lh); const hole = new Uint8Array(lw * lh), a = u.getImageData(0, 0, lw, lh).data; for (let i = 0; i < hole.length; i++) hole[i] = a[i * 4 + 3] > 40 ? 1 : 0
    u.drawImage(photo, (b.x0 - pad) * f, (b.y0 - pad) * f, (w + pad * 2) * f, (h + pad * 2) * f, 0, 0, lw, lh); const px = u.getImageData(0, 0, lw, lh); fillHole(px.data, lw, lh, hole); u.putImageData(px, 0, 0)
    under = canvas(W, H); const v = under.getContext('2d')!; v.imageSmoothingQuality = 'high'; v.drawImage(small, 0, 0, W, H); v.globalCompositeOperation = 'destination-in'; v.drawImage(wide, 0, 0)
  }
  return { cut, shade, ghost, under, pad, k, skin: skinOf(photo, eye, r, f) }
}
