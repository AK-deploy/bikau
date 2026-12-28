import { expect, it } from 'vitest'
import { tidyBox, tidyFace } from '../shared/faces'
import { Pieces } from '../shared/pieces'

it('keeps boxes inside the photo and drops slivers', () => {
  expect(tidyBox({ x0: 90, y0: -5, x1: 10, y1: 120 }, 100, 100)).toEqual({ x0: 10, y0: 0, x1: 90, y1: 100 })
  expect(tidyBox({ x0: 10, y0: 10, x1: 15, y1: 90 }, 100, 100)).toBeNull()
})
it('never lets eyes overlap or leave the thing', () => {
  for (const [a, b, e] of [[10, 12, 40], [50, 50, 200], [90, 10, 30], [-50, 500, 25]] as const) {
    const box = { x0: 0, y0: 0, x1: 100, y1: 80 }, f = tidyFace({ left: { x: a, y: 30 }, right: { x: b, y: 34 }, mouth: { x: 300, y: 300 }, eye: e }, box)
    expect(f.right.x - f.left.x).toBeGreaterThan(0); expect(Math.hypot(f.right.x - f.left.x, f.right.y - f.left.y)).toBeGreaterThanOrEqual(f.eye)
    for (const p of [f.left, f.right, f.mouth]) { expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(100); expect(p.y).toBeLessThanOrEqual(80) }
  }
})
it('hands over each thing as soon as it is complete, however the text is cut', () => {
  const src = JSON.stringify({ things: [{ name: 'a "quoted" } thing', box: { x: 1 }, tags: [{ t: 1 }] }, { name: 'b' }], gossip: [{ who: 0, says: 'hi ] {' }], none: [] })
  for (const size of [1, 3, 7, 1000]) {
    const p = new Pieces(), got: { list: string; json: string }[] = []
    for (let i = 0; i < src.length; i += size) got.push(...p.push(src.slice(i, i + size)))
    expect(got.map(g => g.list)).toEqual(['things', 'things', 'gossip']); expect(JSON.parse(got[0].json).name).toBe('a "quoted" } thing'); expect(JSON.parse(got[2].json).says).toBe('hi ] {')
  }
})
