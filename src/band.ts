// While nobody is haggling, the things on a stall hum one tune together, each on the instrument it is made of.
// Sell the bass guitar and the bass goes with it.
import type { Material } from '../shared/faces'
import { shared } from './voice'

export type Player = { id: string; name?: string; material: Material; size: number; gone?: boolean }
export type Part = 'bass' | 'tune' | 'chords' | 'answer' | 'kick' | 'tick' | 'shaker' | 'bell'
/** `at` and `dur` are seconds inside the loop. `freq` is 0 for parts without a pitch. */
export type Note = { id: string; part: Part; at: number; dur: number; freq: number; gain: number }

export const BPM = 96
const BEAT = 60 / BPM
export const LOOP = 32 * BEAT                       // 8 bars of 4/4
const SWING = 0.6                                   // where the second half of a beat falls
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

// ---------- the tune, in G: [bar, beat, length in beats, midi] ----------
const TUNE: [number, number, number, number][] = [
  [0, 0, .5, 62], [0, .5, .5, 67], [0, 1, .5, 69], [0, 1.5, 1.4, 71], [0, 3, .5, 69], [0, 3.5, .5, 71],
  [1, 0, 1.4, 74], [1, 1.5, .5, 71], [1, 2, 1.8, 67],
  [2, 0, .5, 64], [2, .5, .5, 67], [2, 1, .5, 69], [2, 1.5, 1.4, 71], [2, 3, .5, 69], [2, 3.5, .5, 67],
  [3, 0, 1.4, 76], [3, 1.5, .5, 74], [3, 2, 1.8, 71],
  [4, 0, .5, 72], [4, .5, .5, 72], [4, 1, .5, 76], [4, 1.5, 1.4, 74], [4, 3, .5, 72], [4, 3.5, .5, 71],
  [5, 0, 1, 69], [5, 1, .5, 72], [5, 1.5, .5, 71], [5, 2, 1.8, 67],
  [6, 0, .5, 69], [6, .5, .5, 69], [6, 1, .5, 71], [6, 1.5, 1.4, 69], [6, 3, .5, 66], [6, 3.5, .5, 69],
  [7, 0, 1, 74], [7, 1, .5, 72], [7, 1.5, .5, 69], [7, 2, 1.4, 69],
]
const ANSWER: [number, number, number, number][] = [
  [1, 2.5, .5, 71], [1, 3, 1, 74], [3, 2.5, .5, 76], [3, 3, 1, 79], [5, 2.5, .5, 72], [5, 3, 1, 76], [7, 2, .5, 78], [7, 2.5, .5, 76], [7, 3, 1, 74],
]
const CHORDS = [[55, 59, 62, 67], [52, 59, 64, 67], [55, 60, 64, 67], [57, 62, 66, 69]]   // G, Em, C, D: two bars each
const ROOTS = [43, 40, 36, 38], FIFTHS = [50, 47, 43, 45], LEADS = [[42, 42], [43, 38], [38, 40], [40, 42]]   // LEADS: the step into the next bar
const BELLS: [number, number, number][] = [[1, 3, 86], [1, 3.5, 83], [3, 3, 88], [3, 3.5, 83], [5, 3, 84], [5, 3.5, 79], [7, 3, 81], [7, 3.5, 86]]
// Hands are never exact: a few thousandths early or late, a little louder or softer, the same way every time.
const LATE = [0, 6, -4, 9, 2, -6, 5, 11, -3, 4, 8, -7, 1, 7, -2, 10], LOUD = [1, .9, .96, .84, 1.02, .88, .94, .8, .98, .9, .86, .95]

const PLUCKED = (m: Material) => m === 'string', DRUMS: Material[] = ['wood', 'leather', 'stone'], HUSH: Material[] = ['cloth', 'paper', 'plant'], CHIP: Material[] = ['electronic', 'plastic'], RING: Material[] = ['glass', 'ceramic']

/** Who plays what. Everyone who was ever on the stall keeps a part, so a sale leaves a hole and nobody covers it up. */
export function cast(players: Player[]): Map<string, Part> {
  const left = [...players].sort((a, b) => b.size - a.size || (a.id < b.id ? -1 : 1)), parts = new Map<string, Part>()
  const take = (part: Part, ...tests: ((p: Player) => boolean)[]) => { for (const t of tests) { const i = left.findIndex(t); if (i >= 0) { parts.set(left[i].id, part); left.splice(i, 1); return } } }
  if (left.length > 1) take('bass', p => /\bbass\b/i.test(p.name ?? ''), p => PLUCKED(p.material) && left.filter(x => PLUCKED(x.material) || CHIP.includes(x.material)).length > 1, p => DRUMS.includes(p.material) && left.filter(x => DRUMS.includes(x.material)).length > 1)
  take('tune', p => PLUCKED(p.material), p => CHIP.includes(p.material), p => RING.includes(p.material), p => p.material === 'metal', () => true)
  for (const p of left) {
    const has = (x: Part) => [...parts.values()].filter(v => v === x).length, m = p.material
    parts.set(p.id, PLUCKED(m) ? (has('chords') ? 'answer' : 'chords') : CHIP.includes(m) ? 'answer' : DRUMS.includes(m) ? (!has('kick') ? 'kick' : has('tick') || left.some(x => x.material === 'metal') ? 'shaker' : 'tick') : HUSH.includes(m) ? 'shaker' : RING.includes(m) ? 'bell' : has('tick') ? (has('bell') ? 'shaker' : 'bell') : 'tick')
  }
  return parts
}

/** Every note of one loop, in time order. */
export function arrange(players: Player[]): Note[] {
  const parts = cast(players), out: Note[] = [], anyone = [...parts.values()].includes('chords')
  const when = (bar: number, beat: number) => { const whole = Math.floor(beat), half = beat - whole; return (bar * 4 + whole + (half === .5 ? SWING : half)) * BEAT }
  for (const p of players) {
    if (p.gone) continue
    const part = parts.get(p.id)!; let n = 0
    const put = (bar: number, beat: number, len: number, midi: number, gain: number, more = 0) => { const i = n++ + p.id.length; out.push({ id: p.id, part, at: Math.max(0, when(bar, beat) + LATE[i % 16] / 1000 + more), dur: len * BEAT, freq: midi ? hz(midi) : 0, gain: gain * LOUD[i % 12] }) }
    const strum = (bar: number, beat: number, len: number, gain: number, up = false) => { const c = CHORDS[bar >> 1]; (up ? [...c].reverse().slice(0, 3) : c).forEach((m, i) => put(bar, beat, len, m, gain, i * 0.014)) }
    if (part === 'tune') { for (const [b, t, d, m] of TUNE) put(b, t, d, m, .62); if (!anyone && PLUCKED(p.material)) for (let b = 0; b < 8; b++) { strum(b, 1, .8, .17); strum(b, 3, .8, .19) } }
    if (part === 'answer') for (const [b, t, d, m] of ANSWER) put(b, t, d, m, .4)
    if (part === 'chords') for (let b = 0; b < 8; b++) { strum(b, 0, 1.4, .2); strum(b, 1, .7, .26); strum(b, 2.5, .4, .15, true); strum(b, 3, .7, .27); strum(b, 3.5, .4, .14, true) }
    if (part === 'bass') for (let b = 0; b < 8; b++) { const c = b >> 1; put(b, 0, 1.3, ROOTS[c], .85); put(b, 1.5, .5, ROOTS[c], .6); put(b, 2, 1.2, FIFTHS[c], .74); put(b, 3.5, .5, LEADS[c][b % 2], .6) }
    if (part === 'kick') for (let b = 0; b < 8; b++) { put(b, 0, .4, 0, .85); put(b, 1.5, .3, 0, .4); put(b, 2, .4, 0, .74); if (b % 2) put(b, 3.5, .3, 0, .5) }
    if (part === 'tick') for (let b = 0; b < 8; b++) { put(b, 1, .2, 0, .5); put(b, 2.5, .1, 0, .2); put(b, 3, .2, 0, .55); if (b % 4 === 3) put(b, 3.5, .1, 0, .34) }
    if (part === 'shaker') for (let b = 0; b < 8; b++) for (let e = 0; e < 8; e++) put(b, e / 2, .2, 0, e % 2 ? .42 : .24)
    if (part === 'bell') for (const [b, t, m] of BELLS) put(b, t, 1.6, m, .34)
  }
  return out.filter(n => n.at < LOOP).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))
}

// ---------- instruments ----------
type Kit = { plucks: Map<string, AudioBuffer>; noise: AudioBuffer; body: AudioNode; dry: AudioNode }
const kits = new WeakMap<AudioNode, Kit>()
const dice = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 31 - 1 }

function kit(ctx: BaseAudioContext, out: AudioNode): Kit {
  const had = kits.get(out); if (had) return had
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = noise.getChannelData(0), r = dice(7); for (let i = 0; i < d.length; i++) d[i] = r()
  // One small room for everybody, so seven instruments sound like one stall.
  const len = Math.round(ctx.sampleRate * 0.7), hall = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) { const h = hall.getChannelData(ch), q = dice(31 + ch); let low = 0; for (let i = 0; i < len; i++) { const t = i / ctx.sampleRate; low += (q() - low) * (0.5 - 0.4 * Math.min(1, t * 2)); h[i] = low * Math.exp(-t * 7.5) } }
  const room = ctx.createConvolver(); room.buffer = hall; const wet = ctx.createGain(); wet.gain.value = 0.22; room.connect(wet).connect(out)
  // A wooden box around the strings.
  const a = ctx.createBiquadFilter(), b = ctx.createBiquadFilter(), c = ctx.createBiquadFilter(); a.type = b.type = 'peaking'; a.frequency.value = 112; a.Q.value = 1.6; a.gain.value = 3.5; b.frequency.value = 228; b.Q.value = 1.8; b.gain.value = 3; c.type = 'highshelf'; c.frequency.value = 4200; c.gain.value = -7
  a.connect(b).connect(c).connect(out); c.connect(room); const dry = ctx.createGain(); dry.connect(out); dry.connect(room)
  const k = { plucks: new Map<string, AudioBuffer>(), noise, body: a, dry }; kits.set(out, k); return k
}

/** A plucked string: a soft burst of noise going round a delay line, losing its brightness as a real string does. */
function pluck(ctx: BaseAudioContext, k: Kit, freq: number, low: boolean): AudioBuffer {
  const key = freq.toFixed(1) + low, had = k.plucks.get(key); if (had) return had
  const sr = ctx.sampleRate, period = sr / freq, n = Math.round(sr * (low ? 1.6 : 1.9)), buf = ctx.createBuffer(1, n, sr), y = buf.getChannelData(0), N = Math.floor(period - 0.5), frac = period - 0.5 - N, r = dice(Math.round(freq * 10))
  const burst = new Float32Array(N + 1); let l1 = 0, l2 = 0; const soft = low ? 0.16 : 0.42; for (let i = 0; i <= N; i++) { l1 += (r() - l1) * soft; l2 += (l1 - l2) * soft; burst[i] = l2 }
  const at = Math.max(1, Math.round(N * (low ? 0.24 : 0.19))), ex = burst.map((v, i) => v - burst[(i - at + N + 1) % (N + 1)]), mean = ex.reduce((s, v) => s + v, 0) / ex.length, top = ex.reduce((s, v) => Math.max(s, Math.abs(v - mean)), 1e-6)
  const loss = 0.001 ** (period / sr / (low ? 2.6 : Math.min(3.2, 2.4 * Math.sqrt(330 / freq))))   // seconds to fall by 60 dB
  for (let i = 0; i < n; i++) { const g = (j: number) => (j >= 0 ? y[j] : 0), p = i - N, back = g(p) * (1 - frac) + g(p - 1) * frac, back1 = g(p - 1) * (1 - frac) + g(p - 2) * frac; y[i] = (i <= N ? (ex[i] - mean) / top : 0) + loss * 0.5 * (back + back1) }
  for (let i = 0; i < 400 && i < n; i++) y[n - 1 - i] *= i / 400
  k.plucks.set(key, buf); return buf
}

function sound(ctx: BaseAudioContext, k: Kit, to: AudioNode, n: Note, m: Material, t: number) {
  const g = ctx.createGain(), end = t + n.dur; g.connect(to)
  const env = (peak: number, attack: number, decay: number) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0004, t + attack + decay); g.gain.linearRampToValueAtTime(0, t + attack + decay + 0.02); return t + attack + decay + 0.04 }
  const tone = (type: OscillatorType, f: number, amp: number, stop: number, glide = 0) => { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f * (glide ? glide : 1), t); if (glide) o.frequency.exponentialRampToValueAtTime(f, t + 0.06); a.gain.value = amp; o.connect(a).connect(g); o.start(t); o.stop(stop) }
  const hiss = (type: BiquadFilterType, f: number, q: number, amp: number, stop: number) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), a = ctx.createGain(); s.buffer = k.noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; a.gain.value = amp; s.connect(b).connect(a).connect(g); s.start(t, (n.at * 0.37) % 0.9); s.stop(stop) }
  if (n.part === 'kick') { const e = env(n.gain * 0.6, 0.003, 0.26); tone('sine', 78, 1, e, 2.1); tone('triangle', 187, 0.22, t + 0.1, 1.3); hiss('bandpass', 900, 0.8, 0.25, t + 0.03); return }
  if (n.part === 'tick') { const e = env(n.gain * 0.5, 0.001, 0.09 + n.dur * 0.25); [1, 1.51, 2.27, 3.62].forEach((x, i) => tone('sine', 1180 * x, [.5, .34, .22, .14][i], e)); hiss('highpass', 3800, 0.7, 0.5, t + 0.05); return }
  if (n.part === 'shaker') { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(n.gain * 0.38, t + 0.035); g.gain.exponentialRampToValueAtTime(0.0004, t + 0.12); hiss('bandpass', 5200, 0.9, 1, t + 0.14); return }
  if (n.part === 'bell' || RING.includes(m) || (m === 'metal' && !PLUCKED(m))) { const e = env(n.gain * 0.4, 0.003, 1.3); tone('sine', n.freq, 0.8, e); tone('sine', n.freq * 2.76, 0.2, t + 0.5); tone('sine', n.freq * 5.4, 0.07, t + 0.2); return }
  if (CHIP.includes(m)) { const f = ctx.createBiquadFilter(); g.disconnect(); f.type = 'lowpass'; f.frequency.value = 2100; g.connect(f).connect(to); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(n.gain * 0.38, t + 0.012); g.gain.setTargetAtTime(n.gain * 0.25, t + 0.02, 0.1); g.gain.setTargetAtTime(0, end - 0.05, 0.03); tone('square', n.freq, 0.42, end + 0.2); tone('triangle', n.freq * 1.004, 0.6, end + 0.2); return }
  const low = n.part === 'bass', s = ctx.createBufferSource(); s.buffer = pluck(ctx, k, n.freq, low)
  g.gain.setValueAtTime(n.gain * (low ? 0.38 : 0.95), t); g.gain.setTargetAtTime(0, end + (low ? 0.02 : 0.12), low ? 0.05 : 0.12); s.connect(g); s.start(t); s.stop(end + 0.9)
  if (low) { const o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.value = n.freq; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(0.42, t + 0.012); a.gain.exponentialRampToValueAtTime(0.05, end + 0.1); o.connect(a).connect(g); o.start(t); o.stop(end + 0.5) }
}

/** Plays notes from one loop at `t0`. Works on an OfflineAudioContext too. `door` gives each player its own way out, so it can be shut. */
export function play(ctx: BaseAudioContext, out: AudioNode, notes: Note[], players: Player[], t0: number, door: (id: string) => AudioNode | null = () => null): void {
  const k = kit(ctx, out), of = new Map(players.map(p => [p.id, p.material]))
  for (const n of notes) { const m = of.get(n.id) ?? 'wood', to = door(n.id), strings = PLUCKED(m) || n.part === 'bass'; sound(ctx, k, to ?? (strings ? k.body : k.dry), n, m, Math.max(ctx.currentTime, t0 + n.at)) }
}
/** A player's own way into the room, through the wooden box if it is strung. */
export function doorOf(ctx: BaseAudioContext, out: AudioNode, m: Material, part?: Part): GainNode { const k = kit(ctx, out), g = ctx.createGain(); g.connect(PLUCKED(m) || part === 'bass' ? k.body : k.dry); return g }

/** The live band: looks a little ahead, plays what is due, and lets each thing join or leave while the rest go on. */
export class Band {
  private all: Player[] = []
  private notes: Note[] = []
  private doors = new Map<string, GainNode>()
  private out: GainNode | null = null
  private t0 = 0
  private next = 0
  private timer = 0
  private quiet = false
  set(players: Player[]) {
    const same = (p: Player[]) => p.map(x => x.id + !!x.gone).join()
    if (same(players) === same(this.all)) return
    this.all = players; this.notes = arrange(players)
    const s = shared(); if (!s) return
    for (const p of players) this.doors.get(p.id)?.gain.setTargetAtTime(p.gone ? 0 : 1, s.ctx.currentTime, 0.08)
  }
  start() {
    const s = shared(); if (!s || this.timer) return
    if (!this.out) { this.out = s.ctx.createGain(); this.out.gain.value = 0; this.out.connect(s.out) }
    this.t0 = 0; this.timer = window.setInterval(this.look, 90)
  }
  private look = () => {
    const s = shared(); if (!s || !this.out || s.ctx.state !== 'running' || !this.notes.length) return
    const now = s.ctx.currentTime
    if (!this.t0) { this.t0 = now + 0.12; this.next = this.t0; this.out.gain.cancelScheduledValues(now); this.out.gain.setTargetAtTime(this.quiet ? 0.1 : 0.3, now, 0.5) }
    if (this.next < now) this.next = now // the tab was asleep: pick up from here, never pile up
    const until = now + 0.3, parts = cast(this.all), gone = new Set(this.all.filter(p => p.gone).map(p => p.id))
    for (let loop = Math.floor((this.next - this.t0) / LOOP); this.t0 + loop * LOOP < until; loop++) {
      const at = this.t0 + loop * LOOP, due = this.notes.filter(n => at + n.at >= this.next && at + n.at < until && !gone.has(n.id))
      play(s.ctx, this.out, due, this.all, at, id => { let d = this.doors.get(id); if (!d) { d = doorOf(s.ctx, this.out!, this.all.find(p => p.id === id)!.material, parts.get(id)); this.doors.set(id, d) } return d })
    }
    this.next = until
  }
  stop() { clearInterval(this.timer); this.timer = 0; const s = shared(), o = this.out; if (s && o) { o.gain.setTargetAtTime(0, s.ctx.currentTime, 0.1); setTimeout(() => o.disconnect(), 900); this.out = null; this.doors.clear() } }
  duck(on: boolean) { if (on === this.quiet) return; this.quiet = on; const s = shared(); if (s && this.out && this.t0) this.out.gain.setTargetAtTime(on ? 0.1 : 0.3, s.ctx.currentTime, on ? 0.05 : 0.5) }
}
