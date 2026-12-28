import { describe, expect, it } from 'vitest'
import { MATERIALS, type Material } from '../shared/faces'
import { arrange, cast, LOOP, type Player } from '../src/band'

const VAN: Player[] = [
  { id: 'churn', name: 'Butter churn', material: 'wood', size: .6 }, { id: 'tin', name: 'Pretzel tin', material: 'metal', size: .45 }, { id: 'bass', name: 'Bass guitar', material: 'string', size: .7 },
  { id: 'ac', name: 'Acoustic guitar', material: 'string', size: .75 }, { id: 'fig', name: 'Carved figure', material: 'wood', size: .5 }, { id: 'jumper', name: 'Striped sweater', material: 'cloth', size: .5 }, { id: 'vase', name: 'Blue glass vase', material: 'glass', size: .25 },
]
const G = new Set([0, 2, 4, 6, 7, 9, 11]) // G A B C D E F#

describe('the band', () => {
  it('gives each thing the part it is made for', () => {
    const c = cast(VAN); expect(c.get('bass')).toBe('bass'); expect(c.get('ac')).toBe('tune'); expect(c.get('churn')).toBe('kick'); expect(c.get('tin')).toBe('tick'); expect(c.get('jumper')).toBe('shaker'); expect(c.get('vase')).toBe('bell')
  })
  it('plays the same whatever order they stand in', () => expect(arrange([...VAN].reverse())).toEqual(arrange(VAN)))
  it('loses exactly one part when a thing is sold, whoever it is', () => {
    const all = arrange(VAN)
    for (const p of VAN) expect(arrange(VAN.map(x => (x === p ? { ...x, gone: true } : x)))).toEqual(all.filter(n => n.id !== p.id))
  })
  it('stays in key, in time and in range', () => {
    for (const m of MATERIALS) for (const n of arrange([{ id: 'x', material: m as Material, size: .5 }, ...VAN])) {
      expect(n.at).toBeGreaterThanOrEqual(0); expect(n.at).toBeLessThan(LOOP); expect(n.gain).toBeGreaterThan(0); expect(n.gain).toBeLessThanOrEqual(1)
      if (n.freq) { expect(n.freq).toBeGreaterThan(40); expect(n.freq).toBeLessThan(4000); expect(G.has(Math.round(69 + 12 * Math.log2(n.freq / 440)) % 12)).toBe(true) }
    }
  })
  it('has a tune with one thing, nothing with none, and room for twelve', () => {
    expect(arrange([])).toEqual([])
    for (const m of MATERIALS) expect(cast([{ id: 'x', material: m as Material, size: .5 }]).get('x')).toBe('tune')
    expect(cast(Array.from({ length: 12 }, (_, i) => ({ id: 'p' + i, material: MATERIALS[i] as Material, size: i / 12 }))).size).toBe(12)
  })
})
