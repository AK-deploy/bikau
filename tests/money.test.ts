import { describe, expect, it } from 'vitest'
import { defaultFloor, haggle, namesPrice, roundPrice, split, type Moved } from '../shared/money'

describe('haggle', () => {
  const base = { ask: 14000, floor: 9800, price: 14000, turn: 1 }
  it('does not move for rudeness', () => expect(haggle({ ...base, offer: 2000, moved: 0 })).toEqual({ price: 14000, agreed: false, final: false }))
  it('moves for a good reason', () => {
    const a = haggle({ ...base, offer: 9000, moved: 2 })
    expect(a.price).toBeLessThan(14000); expect(a.price).toBeGreaterThanOrEqual(9800); expect(a.agreed).toBe(false)
  })
  it('agrees at its price and never takes more than the sticker', () => expect(haggle({ ...base, offer: 20000, moved: 0 })).toMatchObject({ price: 14000, agreed: true }))
  it('takes a fair offer once the words have moved it', () => expect(haggle({ ...base, offer: 13000, moved: 3 })).toMatchObject({ agreed: true, price: 13000 }))
  it('goes above a rival hold', () => {
    const a = haggle({ ...base, offer: 9900, moved: 3, rival: 12000 })
    expect(a.agreed).toBe(false); expect(a.price).toBeGreaterThan(12000)
  })
  it('never sells under the secret lowest, whatever is said, in any order', () => {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 20000; i++) {
      const ask = roundPrice(100 + rnd() * 90000), floor = Math.min(ask, defaultFloor(ask)); let price = ask
      for (let turn = 1; turn < 12; turn++) {
        const a = haggle({ ask, floor, price, turn, offer: rnd() < 0.2 ? null : Math.round(rnd() * ask * 1.2), moved: Math.floor(rnd() * 4) as Moved })
        expect(a.price).toBeGreaterThanOrEqual(floor); expect(a.price).toBeLessThanOrEqual(price)
        price = a.price; if (a.agreed) break
      }
    }
  })
  it('stops moving after the last turn', () => expect(haggle({ ...base, turn: 8, offer: null, moved: 3 })).toEqual({ price: 14000, agreed: false, final: true }))
})

it('splits every price without losing a rupee', () => { for (let p = 50; p < 5000; p += 7) { const s = split(p); expect(s.fee + s.owner).toBe(p) } })

it('spots a line that names a price', () => {
  for (const s of ['Give me ₹9000', 'Rs 500 only', 'my lowest is 9,800', 'nine? no, 9 thousand', '9 hazaar final']) expect(namesPrice(s)).toBe(true)
  for (const s of ['My tuner is bent, not my self-respect.', 'Four strings, zero shame!', 'I have 4 strings and 1 bent tuner', 'Student ho?']) expect(namesPrice(s)).toBe(false)
})
