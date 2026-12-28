import { describe, it, expect } from 'vitest'
import { score, type Material, type Mood } from '../src/voice'

const MATERIALS: Material[] = [
  'string', 'wood', 'metal', 'glass', 'ceramic', 'plastic',
  'electronic', 'paper', 'cloth', 'plant', 'stone', 'leather',
]
const MOODS: Mood[] = ['smug', 'hurt', 'laughing', 'shocked', 'sulking', 'tempted', 'melting', 'bored']

const LINE_22 =
  'the old brass bell on the shelf laughs softly whenever the evening wind comes through the open window and wakes sleeping birds'

describe('score', () => {
  it('is deterministic', () => {
    const a = score(LINE_22, 'wood', 0.5, 'smug')
    const b = score(LINE_22, 'wood', 0.5, 'smug')
    expect(a).toEqual(b)
  })

  it('produces ordered, non-overlapping beats', () => {
    for (const mood of MOODS) {
      const beats = score(LINE_22, 'metal', 0.4, mood)
      expect(beats.length).toBeGreaterThan(10)
      for (let i = 1; i < beats.length; i++) {
        expect(beats[i].at).toBeGreaterThanOrEqual(beats[i - 1].at)
        expect(beats[i].at).toBeGreaterThanOrEqual(beats[i - 1].at + beats[i - 1].dur - 1e-9)
      }
    }
  })

  it('takes 2.5 to 6 seconds for a 22-word line, every mood', () => {
    expect(LINE_22.trim().split(/\s+/).length).toBe(22)
    for (const mood of MOODS) {
      const beats = score(LINE_22, 'wood', 0.5, mood)
      const total = beats[beats.length - 1].at + beats[beats.length - 1].dur
      expect(total, mood).toBeGreaterThanOrEqual(2.5)
      expect(total, mood).toBeLessThanOrEqual(6)
    }
  })

  it('bigger things are lower', () => {
    const small = score(LINE_22, 'string', 0.05, 'smug')
    const big = score(LINE_22, 'string', 0.95, 'smug')
    const mean = (bs: { freq: number }[]) => bs.reduce((s, b) => s + b.freq, 0) / bs.length
    expect(mean(small)).toBeGreaterThan(mean(big))
  })

  it('a question ends higher than it began', () => {
    const beats = score('what is this thing called anyway?', 'glass', 0.5, 'smug')
    expect(beats.length).toBeGreaterThan(2)
    expect(beats[beats.length - 1].freq).toBeGreaterThan(beats[0].freq)
  })

  it('gives beats for Hindi in Devanagari', () => {
    const beats = score('नमस्ते दुनिया कैसे हो', 'cloth', 0.5, 'smug')
    expect(beats.length).toBeGreaterThan(0)
  })

  it('returns no beats for an empty string', () => {
    expect(score('', 'wood', 0.5, 'smug')).toEqual([])
    expect(score('   ', 'wood', 0.5, 'smug')).toEqual([])
  })

  it('produces finite in-range values for every material and mood', () => {
    for (const material of MATERIALS) {
      for (const mood of MOODS) {
        const beats = score('hello there, general kenobi. what is thy bidding my master?', material, 0.5, mood)
        expect(beats.length, `${material}/${mood}`).toBeGreaterThan(0)
        for (const b of beats) {
          for (const v of [b.at, b.dur, b.freq, b.gain, b.open]) {
            expect(Number.isFinite(v), `${material}/${mood}`).toBe(true)
          }
          expect(b.at).toBeGreaterThanOrEqual(0)
          expect(b.dur).toBeGreaterThan(0)
          expect(b.freq).toBeGreaterThanOrEqual(40)
          expect(b.freq).toBeLessThanOrEqual(3000)
          expect(b.gain).toBeGreaterThanOrEqual(0)
          expect(b.gain).toBeLessThanOrEqual(1)
          expect(b.open).toBeGreaterThanOrEqual(0)
          expect(b.open).toBeLessThanOrEqual(1)
        }
      }
    }
  })
})
