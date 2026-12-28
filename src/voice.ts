export type Material =
  | 'string' | 'wood' | 'metal' | 'glass' | 'ceramic' | 'plastic'
  | 'electronic' | 'paper' | 'cloth' | 'plant' | 'stone' | 'leather'
export type Mood = 'smug' | 'hurt' | 'laughing' | 'shocked' | 'sulking' | 'tempted' | 'melting' | 'bored'

export type Beat = { at: number; dur: number; freq: number; gain: number; open: number }

// ---------- score() ----------

const PENTA = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3] as const

// vowel -> pentatonic degree, mouth openness, base duration
const VOWEL_DEGREE: Record<string, number> = { i: 0, u: 1, r: 1, e: 2, y: 2, o: 3, a: 4 }
const VOWEL_OPEN: Record<string, number> = { i: 0.16, u: 0.22, r: 0.35, e: 0.55, y: 0.5, o: 0.82, a: 0.95 }
const VOWEL_DUR: Record<string, number> = { i: 0.095, u: 0.095, r: 0.1, e: 0.11, y: 0.105, o: 0.12, a: 0.125 }

// Devanagari vowel signs (matras) that follow a consonant
const MATRA_VOWEL: Record<number, string> = {
  0x93e: 'a', 0x93f: 'i', 0x940: 'i', 0x941: 'u', 0x942: 'u', 0x943: 'r',
  0x947: 'e', 0x948: 'e', 0x94b: 'o', 0x94c: 'o',
}
const DEV_INDEP_VOWEL: Record<number, string> = {
  0x904: 'a', 0x905: 'a', 0x906: 'r', 0x907: 'i', 0x908: 'i', 0x909: 'u', 0x90a: 'u',
  0x90b: 'r', 0x90c: 'r', 0x90d: 'e', 0x90e: 'e', 0x90f: 'o', 0x910: 'o',
}
const DEV_CONS = /[\u0915-\u0939\u0958-\u095F]/
const DEV_MATRA = /[\u093E-\u094C]/
const DEV_HALANT = 0x94d

const GAP_SMALL = 0.018
const GAP_WORD = 0.055
const GAP_COMMA = 0.28
const GAP_SENT = 0.5

const MOOD_TEMPO: Record<Mood, number> = {
  smug: 1, hurt: 1.22, laughing: 0.72, shocked: 0.95, sulking: 1.22, tempted: 1, melting: 1.18, bored: 1.1,
}
const MOOD_GAIN: Record<Mood, number> = {
  smug: 1, hurt: 0.85, laughing: 1.05, shocked: 1, sulking: 0.8, tempted: 1, melting: 0.7, bored: 0.75,
}

// small deterministic nudge per material so the score hints at the timbre
const MAT_FREQ: Record<Material, number> = {
  string: 0.98, wood: 1, metal: 1.04, glass: 1.07, ceramic: 1.02, plastic: 0.99,
  electronic: 1, paper: 1.01, cloth: 0.96, plant: 1, stone: 0.94, leather: 0.97,
}
const MAT_DUR: Record<Material, number> = {
  string: 1, wood: 0.9, metal: 0.85, glass: 1.25, ceramic: 1.05, plastic: 0.8,
  electronic: 0.85, paper: 0.95, cloth: 1.15, plant: 1.05, stone: 0.9, leather: 1.2,
}

function latinVowel(ch: string): string | null {
  const base = ch.normalize('NFD')[0] ?? ''
  const l = base.toLowerCase()
  return 'aeiouy'.includes(l) && /[a-z]/i.test(base) ? l : null
}

function moodSemitones(mood: Mood, i: number, n: number): number {
  const p = n <= 1 ? 0 : i / (n - 1)
  switch (mood) {
    case 'laughing': return 3.5 * Math.sin(i * 2.3)
    case 'hurt': return -5 * p
    case 'sulking': return -6 * p
    case 'shocked': return 7 * Math.exp(-i / 3)
    case 'bored': return 1.2 * Math.sin(i * 1.1)
    case 'smug': return 1.5 + 2 * Math.sin(i * 0.8 + 0.6)
    case 'tempted': return 5 * p
    case 'melting': return -1.5 * Math.sin(i * 0.5) - p
  }
}

type Ev = { vowel: string; gap: number; closed: boolean }

function tokenize(text: string): Ev[] {
  const events: Ev[] = []
  let pendingGap = 0
  let runVowel = ''
  let runGap = 0
  const chars = Array.from(text)

  const emit = (vowel: string) => {
    events.push({ vowel, gap: pendingGap, closed: false })
    pendingGap = GAP_SMALL
  }
  const flushRun = () => {
    if (runVowel) {
      events.push({ vowel: runVowel[0], gap: runGap, closed: false })
      runVowel = ''
      pendingGap = GAP_SMALL
    }
  }

  for (const ch of chars) {
    const cp = ch.codePointAt(0)!
    const lv = latinVowel(ch)
    if (lv) {
      if (!runVowel) runGap = pendingGap
      runVowel += lv
      continue
    }
    flushRun()
    if (cp in DEV_INDEP_VOWEL) { emit(DEV_INDEP_VOWEL[cp][0]); continue }
    if (DEV_CONS.test(ch)) { emit('a'); continue }
    if (DEV_MATRA.test(ch)) {
      const v = MATRA_VOWEL[cp]
      const last = events[events.length - 1]
      if (v && last) last.vowel = v
      continue
    }
    if (cp === DEV_HALANT) {
      const last = events[events.length - 1]
      if (last) last.closed = true
      continue
    }
    // separators
    if (/[.!?]/.test(ch)) pendingGap = Math.max(pendingGap, GAP_SENT)
    else if (/[,;:]/.test(ch)) pendingGap = Math.max(pendingGap, GAP_COMMA)
    else if (/\s/.test(ch)) pendingGap = Math.max(pendingGap, GAP_WORD)
    else if (/[\-\u2014\u2013]/.test(ch)) pendingGap = Math.max(pendingGap, GAP_COMMA)
  }
  flushRun()
  return events
}

export function score(text: string, material: Material, size: number, mood: Mood): Beat[] {
  const s = Math.min(1, Math.max(0, size))
  const baseFreq = 900 - 810 * s // 900 Hz tiny .. 90 Hz huge
  const isQuestion = /\?\s*$/.test(text)
  const tempo = MOOD_TEMPO[mood]
  const matF = MAT_FREQ[material]
  const matD = MAT_DUR[material]

  const events = tokenize(text)
  const n = events.length
  const beats: Beat[] = []
  let cursor = 0

  for (let i = 0; i < n; i++) {
    const ev = events[i]
    const vowel = ev.vowel
    const deg = VOWEL_DEGREE[vowel] ?? 2
    let open = VOWEL_OPEN[vowel] ?? 0.5
    const durBase = VOWEL_DUR[vowel] ?? 0.11
    const dur = durBase * tempo * matD * (ev.closed ? 0.45 : 1)
    if (ev.closed) open = Math.min(open, 0.3)

    const semi = moodSemitones(mood, i, n)
    let freq = baseFreq * PENTA[deg] * matF * Math.pow(2, semi / 12)
    if (isQuestion && i >= n - 5) {
      const q = (i - (n - 5)) / 4
      freq *= 1 + 1.4 * Math.max(0, q)
    }
    freq = Math.min(2400, Math.max(50, freq))

    const at = cursor + ev.gap
    beats.push({
      at,
      dur,
      freq,
      gain: Math.min(1, Math.max(0.05, (0.45 + open * 0.4) * MOOD_GAIN[mood])),
      open,
    })
    cursor = at + dur
  }

  // guarantee a question audibly rises: last beat ends above the first
  if (isQuestion && beats.length > 1) {
    const first = beats[0].freq
    const last = beats[beats.length - 1]
    if (last.freq <= first * 1.02) last.freq = Math.min(2400, first * 1.15)
  }
  return beats
}

// ---------- speak() ----------

let sharedCtx: AudioContext | null = null
let bus: GainNode | null = null
let busComp: DynamicsCompressorNode | null = null
let muted = false
let noiseBuf: AudioBuffer | null = null
let noiseCtx: BaseAudioContext | null = null

function audioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AC = window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  if (!sharedCtx) sharedCtx = new AC()
  return sharedCtx
}

export function unlock(): void {
  const c = audioCtx()
  if (c && c.state === 'suspended') void c.resume()
}
export function setMuted(m: boolean): void {
  muted = m
  if (bus) bus.gain.setTargetAtTime(m ? 0 : 1, sharedCtx ? sharedCtx.currentTime : 0, 0.02)
}
export function isMuted(): boolean { return muted }
/** Where the voices come out, so the band goes through the same mute button and compressor. */
export function shared(): { ctx: AudioContext; out: AudioNode } | null { const c = audioCtx(); return c ? { ctx: c, out: getBus(c) } : null }

function getNoise(c: BaseAudioContext): AudioBuffer {
  if (!noiseBuf || noiseCtx !== c) {
    const len = c.sampleRate
    noiseBuf = c.createBuffer(1, len, c.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    noiseCtx = c
  }
  return noiseBuf
}

function getBus(c: AudioContext): GainNode {
  if (!bus || !busComp || sharedCtx !== c) {
    busComp = c.createDynamicsCompressor()
    busComp.threshold.value = -14
    busComp.knee.value = 18
    busComp.ratio.value = 12
    busComp.attack.value = 0.003
    busComp.release.value = 0.18
    bus = c.createGain()
    bus.gain.value = muted ? 0 : 1
    bus.connect(busComp)
    busComp.connect(c.destination)
  }
  return bus
}

// Karplus-Strong plucked string rendered into a buffer
function ksBuffer(c: BaseAudioContext, freq: number, dur: number): AudioBuffer {
  const sr = c.sampleRate
  const len = Math.max(64, Math.floor(dur * sr))
  const buf = c.createBuffer(1, len, sr)
  const d = buf.getChannelData(0)
  const N = Math.max(2, Math.round(sr / Math.max(30, freq)))
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  const decay = 0.9965
  for (let i = N; i < len; i++) {
    const a = d[i - N]
    const b = i - N - 1 >= 0 ? d[i - N - 1] : a
    d[i] = decay * 0.5 * (a + b)
  }
  const fade = Math.floor(sr * 0.015)
  for (let i = Math.max(0, len - fade); i < len; i++) d[i] *= (len - i) / fade
  return buf
}

function envGain(c: BaseAudioContext, t: number, dur: number, peak: number): GainNode {
  const g = c.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(peak, t + 0.006)
  g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.03, dur))
  return g
}

function osc(c: BaseAudioContext, type: OscillatorType, f: number, t: number, stop: number): OscillatorNode {
  const o = c.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  o.start(t)
  o.stop(stop)
  return o
}

function noiseSrc(c: BaseAudioContext, t: number, stop: number): AudioBufferSourceNode {
  const s = c.createBufferSource()
  s.buffer = getNoise(c)
  s.loop = true
  s.start(t)
  s.stop(stop)
  return s
}

function filt(c: BaseAudioContext, type: BiquadFilterType, f: number, q = 1): BiquadFilterNode {
  const b = c.createBiquadFilter()
  b.type = type
  b.frequency.value = f
  b.Q.value = q
  return b
}

// Build one material voice into `out` (an enveloped gain). All times absolute.
function voice(c: AudioContext, material: Material, freq: number, dur: number, t: number, out: GainNode): void {
  const tail = t + dur * 1.3 + 0.08
  switch (material) {
    case 'string': {
      const s = c.createBufferSource()
      s.buffer = ksBuffer(c, freq, dur * 1.1)
      const lp = filt(c, 'lowpass', freq * 6, 0.5)
      s.connect(lp); lp.connect(out)
      s.start(t); s.stop(t + dur * 1.2 + 0.05)
      break
    }
    case 'wood': {
      osc(c, 'triangle', freq * 0.5, t, t + dur * 0.6).connect(out)
      const n = noiseSrc(c, t, t + 0.03)
      const bp = filt(c, 'bandpass', freq * 3, 2)
      n.connect(bp); bp.connect(out)
      break
    }
    case 'metal': {
      const partials: Array<[number, number]> = [[1, 1], [2.76, 0.45], [5.4, 0.22]]
      for (const [r, g0] of partials) {
        const g = c.createGain(); g.gain.value = g0
        osc(c, 'sine', freq * r, t, tail).connect(g); g.connect(out)
      }
      break
    }
    case 'glass': {
      osc(c, 'sine', freq * 2, t, tail).connect(out)
      const g = c.createGain(); g.gain.value = 0.3
      osc(c, 'sine', freq * 5.52, t, tail).connect(g); g.connect(out)
      break
    }
    case 'ceramic': {
      osc(c, 'sine', freq * 2.4, t, t + dur * 0.7).connect(out)
      const g = c.createGain(); g.gain.value = 0.4
      osc(c, 'sine', freq * 3.9, t, t + dur * 0.5).connect(g); g.connect(out)
      const n = noiseSrc(c, t, t + 0.02)
      const lp = filt(c, 'lowpass', freq * 5)
      n.connect(lp); lp.connect(out)
      break
    }
    case 'plastic': {
      const o = c.createOscillator()
      o.type = 'sine'
      o.frequency.setValueAtTime(freq * 1.6, t)
      o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.7), t + dur * 0.5)
      o.start(t); o.stop(t + dur * 0.6)
      o.connect(out)
      const n = noiseSrc(c, t, t + 0.015)
      const bp = filt(c, 'bandpass', freq * 4, 3)
      n.connect(bp); bp.connect(out)
      break
    }
    case 'electronic': {
      const lp = filt(c, 'lowpass', freq * 5, 0.7)
      const g = c.createGain(); g.gain.value = 0.5
      osc(c, 'square', freq, t, tail).connect(lp)
      osc(c, 'square', freq * 1.007, t, tail).connect(lp)
      lp.connect(g); g.connect(out)
      break
    }
    case 'paper': {
      const n = noiseSrc(c, t, t + dur)
      const bp = filt(c, 'bandpass', freq * 3.5, 1.2)
      n.connect(bp); bp.connect(out)
      const g = c.createGain(); g.gain.value = 0.15
      osc(c, 'sine', freq * 0.5, t, tail).connect(g); g.connect(out)
      break
    }
    case 'cloth': {
      const g = c.createGain(); g.gain.value = 0.6
      const lp = filt(c, 'lowpass', 320, 0.5)
      osc(c, 'sine', freq * 0.5, t, tail).connect(g)
      noiseSrc(c, t, t + dur).connect(lp); lp.connect(g)
      g.connect(out)
      break
    }
    case 'plant': {
      const n = noiseSrc(c, t, t + dur)
      const bp = filt(c, 'bandpass', freq * 4, 0.8)
      const bg = c.createGain(); bg.gain.value = 0.7
      n.connect(bp); bp.connect(bg); bg.connect(out)
      const og = c.createGain(); og.gain.value = 0.18
      const lp = filt(c, 'lowpass', freq * 2)
      osc(c, 'sawtooth', freq * 0.5, t, tail).connect(lp); lp.connect(og); og.connect(out)
      break
    }
    case 'stone': {
      const o = c.createOscillator()
      o.type = 'sine'
      o.frequency.setValueAtTime(freq * 1.8, t)
      o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.5), t + dur * 0.45)
      o.start(t); o.stop(t + dur * 0.6)
      o.connect(out)
      const n = noiseSrc(c, t, t + 0.04)
      const lp = filt(c, 'lowpass', freq * 2.5)
      n.connect(lp); lp.connect(out)
      break
    }
    case 'leather': {
      const o = c.createOscillator()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(freq * 1.4, t)
      o.frequency.linearRampToValueAtTime(freq * 0.75, t + dur)
      o.start(t); o.stop(tail)
      const lp = filt(c, 'lowpass', freq * 3, 2)
      const g = c.createGain(); g.gain.value = 0.4
      o.connect(lp); lp.connect(g); g.connect(out)
      const n = noiseSrc(c, t, t + dur)
      const bp = filt(c, 'bandpass', freq * 2.5, 4)
      const ng = c.createGain(); ng.gain.value = 0.5
      n.connect(bp); bp.connect(ng); ng.connect(out)
      break
    }
  }
}

export function speak(
  text: string,
  o: {
    material: Material
    size: number
    mood: Mood
    volume?: number
    onMouth?: (open: number) => void
    onEnd?: () => void
  },
): () => void {
  const beats = score(text, o.material, o.size, o.mood)
  const total = beats.length ? beats[beats.length - 1].at + beats[beats.length - 1].dur : 0

  const timers = new Set<ReturnType<typeof setTimeout>>()
  let ended = false
  const clearTimers = () => { for (const t of timers) clearTimeout(t); timers.clear() }
  const later = (fn: () => void, ms: number) => {
    const id = setTimeout(() => { timers.delete(id); fn() }, Math.max(0, ms))
    timers.add(id)
  }
  const finish = () => {
    if (ended) return
    ended = true
    clearTimers()
    o.onMouth?.(0)
    o.onEnd?.()
  }

  for (const b of beats) {
    later(() => o.onMouth?.(b.open), b.at * 1000)
    later(() => o.onMouth?.(b.open * 0.35), (b.at + b.dur * 0.8) * 1000)
  }
  later(finish, (total + 0.05) * 1000)

  const c = audioCtx()
  let spk: GainNode | null = null
  if (c && c.state === 'running' && !muted) {
    spk = c.createGain()
    spk.gain.value = o.volume ?? 0.9
    spk.connect(getBus(c))
    const t0 = c.currentTime
    for (const beat of beats) {
      const t = t0 + beat.at
      const env = envGain(c, t, beat.dur, beat.gain)
      env.connect(spk)
      voice(c, o.material, beat.freq, beat.dur, t, env)
    }
  }

  let stopped = false
  return () => {
    if (stopped) return
    stopped = true
    clearTimers()
    if (spk && c) {
      const now = c.currentTime
      spk.gain.cancelScheduledValues(now)
      spk.gain.setValueAtTime(spk.gain.value, now)
      spk.gain.linearRampToValueAtTime(0, now + 0.04)
      const sp = spk
      setTimeout(() => { try { sp.disconnect() } catch { /* already gone */ } }, 120)
    }
    finish()
  }
}
