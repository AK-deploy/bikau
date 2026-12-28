export const MATERIALS = ['string', 'wood', 'metal', 'glass', 'ceramic', 'plastic', 'electronic', 'paper', 'cloth', 'plant', 'stone', 'leather'] as const
export type Material = (typeof MATERIALS)[number]
export const MOODS = ['smug', 'hurt', 'laughing', 'shocked', 'sulking', 'tempted', 'melting', 'bored'] as const
export type Mood = (typeof MOODS)[number]

export type Box = { x0: number; y0: number; x1: number; y1: number }
export type Point = { x: number; y: number }
export type Face = { left: Point; right: Point; mouth: Point; eye: number }

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))

/** Keep the box inside the photo, the right way round, and never thinner than a finger. */
export function tidyBox(b: Box, w: number, h: number): Box | null {
  const x0 = clamp(Math.min(b.x0, b.x1), 0, w), x1 = clamp(Math.max(b.x0, b.x1), 0, w)
  const y0 = clamp(Math.min(b.y0, b.y1), 0, h), y1 = clamp(Math.max(b.y0, b.y1), 0, h)
  if (x1 - x0 < 12 || y1 - y0 < 12) return null
  return { x0, y0, x1, y1 }
}

/** Eyes that sit on the thing, do not overlap and are not lost: whatever the model said, code has the last word. */
export function tidyFace(f: Face, b: Box): Face {
  const w = b.x1 - b.x0, h = b.y1 - b.y0
  const inX = (n: number) => clamp(n, b.x0 + w * 0.04, b.x1 - w * 0.04)
  const inY = (n: number) => clamp(n, b.y0 + h * 0.03, b.y1 - h * 0.03)
  let left = { x: inX(f.left.x), y: inY(f.left.y) }, right = { x: inX(f.right.x), y: inY(f.right.y) }
  if (left.x > right.x) [left, right] = [right, left]
  let gap = Math.hypot(right.x - left.x, right.y - left.y)
  const biggest = Math.max(14, Math.min(w, h) * 0.62)
  let eye = clamp(f.eye, 12, biggest)
  if (gap < eye * 1.04) {
    // Spread them if there is room on the thing, then shrink what is left.
    const angle = gap > eye * 0.5 ? clamp(Math.atan2(right.y - left.y, right.x - left.x), -0.9, 0.9) : 0
    const half = Math.min(eye * 0.53, w * 0.42)
    const mx = clamp((left.x + right.x) / 2, b.x0 + half, b.x1 - half), my = (left.y + right.y) / 2
    left = { x: inX(mx - Math.cos(angle) * half), y: inY(my - Math.sin(angle) * half) }
    right = { x: inX(mx + Math.cos(angle) * half), y: inY(my + Math.sin(angle) * half) }
    gap = Math.max(8, Math.hypot(right.x - left.x, right.y - left.y))
    eye = Math.min(eye, gap / 1.04)
  }
  return { left, right, mouth: { x: inX(f.mouth.x), y: inY(f.mouth.y) }, eye }
}

/** 0 tiny to 1 huge, for how low the voice is. */
export function bigness(b: Box, w: number, h: number): number {
  return clamp(Math.sqrt(((b.x1 - b.x0) * (b.y1 - b.y0)) / (w * h)) * 1.6, 0, 1)
}
