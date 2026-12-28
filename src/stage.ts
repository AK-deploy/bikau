// The whole picture is one canvas: the photo, the things standing off it, their faces, and the camera that swings to whoever talks.
// Words and buttons are ordinary HTML laid over it; `where()` tells them where to stand.
import type { Box, Face, Mood } from '../shared/faces'
import { drawEye, drawMouth, LOOKS, roll, type Eyeball, type Look } from './face'
import { loadImage, makeParts, type Parts } from './sticker'

export type Actor = { id: string; box: Box; face: Face; mask: string | null; awake: boolean; never: boolean; sold: boolean }
type Body = {
  a: Actor; parts: Parts | null; maskUrl: string | null; born: number; up: number; upV: number; hop: number; hopV: number; lean: number; leanV: number
  mood: keyof typeof LOOKS; look: Look; talk: number; talkTo: number; balls: [Eyeball, Eyeball]; blinkAt: number; blink: number; gone: number; glance: { x: number; y: number; until: number }; focus: number
}
export type Cam = { x: number; y: number; s: number }
const F = 1400                         // lens length in screen pixels: how strongly near things stand out
const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)

export class Stage {
  private g: CanvasRenderingContext2D
  private photo: HTMLImageElement | null = null
  private bodies = new Map<string, Body>()
  private cam: Cam = { x: 0, y: 0, s: 1 }
  private vel: Cam = { x: 0, y: 0, s: 0 }
  private aim: Cam = { x: 0, y: 0, s: 1 }
  private last = 0
  private raf = 0
  private tilt = { x: 0, y: 0, tx: 0, ty: 0 }
  private pointer: { x: number; y: number } | null = null
  private vw = 0; private vh = 0; private dpr = 1
  private safe = { top: 0, bottom: 0, left: 0, right: 0 }
  private held: { x: number; y: number; cx: number; cy: number; moved: number } | null = null
  private free = true                  // true while nobody is being visited: the view may be dragged
  focus: string | null = null
  onFrame: (() => void) | null = null
  onTap: ((id: string | null) => void) | null = null
  calm = false                         // the person asked for less motion
  drift = 0                            // a slow pan for a stall nobody is touching
  clock: (() => number) | null = null  // the film drives time by hand

  constructor(private el: HTMLCanvasElement, private w: number, private h: number) {
    this.g = el.getContext('2d', { alpha: false })!
    this.resize(); this.home(true)
    addEventListener('resize', this.resize)
    el.addEventListener('pointerdown', this.down); addEventListener('pointermove', this.move); addEventListener('pointerup', this.up); addEventListener('pointercancel', this.up)
    addEventListener('deviceorientation', this.lean)
    if (!('film' in window)) this.raf = requestAnimationFrame(this.tick)
  }
  destroy() {
    cancelAnimationFrame(this.raf); removeEventListener('resize', this.resize); this.el.removeEventListener('pointerdown', this.down)
    removeEventListener('pointermove', this.move); removeEventListener('pointerup', this.up); removeEventListener('pointercancel', this.up); removeEventListener('deviceorientation', this.lean)
  }
  async setPhoto(url: string) { this.photo = await loadImage(url); for (const b of this.bodies.values()) b.parts = null; this.home(true) }
  get ready() { return !!this.photo }

  setActors(list: Actor[]) {
    const now = this.time()
    for (const a of list) {
      const b = this.bodies.get(a.id)
      if (!b) {
        const n: Body = { a, parts: null, maskUrl: null, born: now, up: 0, upV: 0, hop: 0, hopV: 0, lean: 0, leanV: 0, mood: 'calm', look: { ...LOOKS.asleep }, talk: 0, talkTo: 0, balls: [{ x: 0, y: 0.3, vx: 6, vy: 0 }, { x: 0, y: 0.3, vx: -5, vy: 2 }], blinkAt: now + 2 + Math.random() * 3, blink: 0, gone: a.sold ? 1 : 0, glance: { x: 0, y: 0, until: 0 }, focus: 0 }
        this.bodies.set(a.id, n)
      } else {
        if (a.sold && !b.a.sold) { b.hopV = 0; b.mood = 'laughing' }
        if (!a.sold && b.a.sold) b.gone = 0
        b.a = a
      }
    }
    for (const id of [...this.bodies.keys()]) if (!list.some(a => a.id === id)) this.bodies.delete(id)
    if (this.free && !this.held) this.aim = this.clamp({ ...this.aim, s: this.wide().s, x: this.drift ? this.aim.x : this.wide().x })
  }
  mood(id: string, m: Mood | 'calm') { const b = this.bodies.get(id); if (b) { b.mood = m; if (m === 'shocked' || m === 'laughing') b.hopV = 260 } }
  mouth(id: string, open: number) { const b = this.bodies.get(id); if (b) { if (open > b.talkTo + 0.3) b.leanV += (Math.random() - 0.5) * 0.7; b.talkTo = open } }
  jump(id: string, v = 340) { const b = this.bodies.get(id); if (b) b.hopV = v }

  /** Room the words and buttons take from each side; the camera frames what is left. */
  inset(s: Partial<Stage['safe']>) { this.safe = { top: 0, bottom: 0, left: 0, right: 0, ...s }; this.reaim() }
  visit(id: string | null) { this.focus = id; this.free = !id; this.reaim() }
  home(now = false) { this.focus = null; this.free = true; this.aim = this.wide(); if (now) { this.cam = { ...this.aim }; this.vel = { x: 0, y: 0, s: 0 } } }
  /** Nudges the wide view so a talking thing is on screen, without zooming in. */
  glanceAt(id: string) {
    const b = this.bodies.get(id); if (!b || !this.free || this.held || this.drift) return
    const c = this.wide(), hw = this.vw / 2 / c.s, m = 20 / c.s, { x0, x1 } = b.a.box, at = Math.abs(this.aim.x - c.x) * c.s < 4 || x1 - x0 > hw * 2 ? c.x : this.aim.x
    this.aim = this.clamp({ x: Math.max(x1 + m - hw, Math.min(x0 - m + hw, at)), y: c.y, s: c.s })
  }
  cut(c: Cam) { this.cam = { ...c }; this.aim = { ...c }; this.vel = { x: 0, y: 0, s: 0 }; this.free = false }
  get size() { return { w: this.vw, h: this.vh } }
  camera() { return { ...this.cam } }

  private wide(): Cam {
    const cover = Math.max(this.vw / this.w, this.vh / this.h) * 1.015, on = [...this.bodies.values()].filter(b => b.a.awake).map(b => b.a.box)
    if (!on.length) return this.clamp({ x: this.w / 2, y: this.h / 2, s: cover })
    // Fill the screen with the photo, but step back a little if that would cut a thing off at the side.
    const x0 = Math.min(...on.map(b => b.x0)), x1 = Math.max(...on.map(b => b.x1)), fit = (this.vw * 0.95) / (x1 - x0)
    const s = fit > cover * 0.8 ? Math.min(cover, fit) : cover, half = this.vw / 2 / s, edge = (this.vw * 0.02) / s
    return this.clamp({ x: fit > cover * 0.8 ? Math.min(Math.max(this.w / 2, x1 + edge - half), x0 - edge + half) : this.w / 2, y: this.h / 2, s })
  }
  private reaim() {
    const b = this.focus ? this.bodies.get(this.focus) : null
    if (!b) { this.aim = this.clamp({ ...this.aim, s: this.wide().s }); return }
    const { x0, y0, x1, y1 } = b.a.box, f = b.a.face, W = this.vw - this.safe.left - this.safe.right, H = this.vh - this.safe.top - this.safe.bottom
    const fit = Math.min((W * 0.86) / (x1 - x0), (H * 0.86) / (y1 - y0)), eyes = Math.min(W, H) * 0.2 / f.eye, base = this.wide().s
    // Close enough to read its face, far enough to see what it is.
    const s = Math.min(Math.max(fit < eyes ? Math.sqrt(fit * eyes) : eyes, base * 1.12), base * 3.4)
    // Look at the thing, leaning towards its face when it is too tall to fit.
    const mx = (f.left.x + f.right.x) / 2, my = (f.left.y + f.right.y) / 2, over = Math.min(1, Math.max(0, (Math.max((y1 - y0) / H, (x1 - x0) / W) * s - 0.8) * 1.6))
    const cx = (x0 + x1) / 2 * (1 - over) + mx * over, cy = (y0 + y1) / 2 * (1 - over) + (my + f.eye * 0.5) * over
    this.aim = this.clamp({ x: cx - (this.safe.left - this.safe.right) / 2 / s, y: cy - (this.safe.top - this.safe.bottom) / 2 / s, s })
  }
  private clamp(c: Cam): Cam {
    const hw = this.vw / 2 / c.s, hh = this.vh / 2 / c.s, lim = (v: number, h: number, size: number) => (h * 2 >= size ? size / 2 : Math.min(size - h, Math.max(h, v)))
    // The card at the bottom hides part of the view, so the camera may look that much past the photo's lower edge.
    const y = this.focus ? Math.min(this.h - hh + (this.safe.bottom * 0.94) / c.s, Math.max(Math.min(hh, this.h - hh + (this.safe.bottom * 0.94) / c.s), c.y)) : lim(c.y, hh, this.h)
    return { x: lim(c.x, hw, this.w), y, s: c.s }
  }
  private resize = () => {
    const r = this.el.getBoundingClientRect(); this.vw = r.width || innerWidth; this.vh = r.height || innerHeight; this.dpr = Math.min(2, devicePixelRatio || 1)
    this.el.width = Math.round(this.vw * this.dpr); this.el.height = Math.round(this.vh * this.dpr)
    if (this.focus) this.reaim(); else { this.aim = this.wide(); this.cam = { ...this.aim } }
  }
  private down = (e: PointerEvent) => { this.held = { x: e.clientX, y: e.clientY, cx: this.aim.x, cy: this.aim.y, moved: 0 } }
  private move = (e: PointerEvent) => {
    this.pointer = { x: e.clientX, y: e.clientY }
    if (e.pointerType === 'mouse') { this.tilt.tx = e.clientX / this.vw - 0.5; this.tilt.ty = e.clientY / this.vh - 0.5 }
    if (!this.held) return
    this.held.moved = Math.max(this.held.moved, Math.hypot(e.clientX - this.held.x, e.clientY - this.held.y))
    if (this.free && this.held.moved > 6) { this.drift = 0; this.aim = this.clamp({ x: this.held.cx - (e.clientX - this.held.x) / this.cam.s, y: this.held.cy - (e.clientY - this.held.y) / this.cam.s, s: this.aim.s }); this.cam.x += (this.aim.x - this.cam.x) * 0.6; this.cam.y += (this.aim.y - this.cam.y) * 0.6 }
  }
  private up = (e: PointerEvent) => {
    const h = this.held; this.held = null
    if (h && h.moved <= 6 && e.type === 'pointerup') { this.drift = 0; this.onTap?.(this.hit(e.clientX, e.clientY)) }
  }
  private lean = (e: DeviceOrientationEvent) => { if (e.gamma !== null && e.beta !== null) { this.tilt.tx = Math.max(-0.6, Math.min(0.6, e.gamma / 45)); this.tilt.ty = Math.max(-0.6, Math.min(0.6, (e.beta - 45) / 45)) } }
  hit(x: number, y: number): string | null {
    const p = this.world(x, y); let best: string | null = null, small = Infinity
    for (const [id, b] of this.bodies) { const q = b.a.box; if (p.x >= q.x0 && p.x <= q.x1 && p.y >= q.y0 && p.y <= q.y1) { const s = (q.x1 - q.x0) * (q.y1 - q.y0); if (s < small) { small = s; best = id } } }
    return best
  }
  private world(x: number, y: number) { return { x: this.cam.x + (x - this.vw / 2) / this.cam.s, y: this.cam.y + (y - this.vh / 2) / this.cam.s } }

  /** A point on the photo, `z` photo pixels in front of it, on the screen. */
  screen(x: number, y: number, z = 0) {
    const s = F / (F / this.cam.s - z), tx = this.tilt.x * z * 0.9, ty = this.tilt.y * z * 0.9
    return { x: this.vw / 2 + (x + tx - this.cam.x) * s, y: this.vh / 2 + (y + ty - this.cam.y) * s, s }
  }
  private lift(b: Body) { return (b.up * 0.03 + b.focus * 0.02) * this.w }
  /** Where the words about a thing should stand: its top right corner, its mouth, and its box on screen. */
  where(id: string) {
    const b = this.bodies.get(id); if (!b) return null
    const q = b.a.box, z = this.lift(b), p0 = this.screen(q.x0, q.y0, z), p1 = this.screen(q.x1, q.y1, z), f = b.a.face, m = this.screen(f.mouth.x, f.mouth.y, z), e = this.screen((f.left.x + f.right.x) / 2, Math.min(f.left.y, f.right.y) - f.eye / 2, z)
    const re = this.screen(f.right.x, f.right.y, z)
    return { temple: re.x, cheek: this.screen(f.left.x, f.left.y, z).x, x0: p0.x, y0: p0.y - b.hop * p0.s, x1: p1.x, y1: p1.y, mouth: m, brow: e, awake: ease((this.time() - b.born) / 0.5), gone: b.gone, eye: f.eye * p0.s }
  }
  private time() { return this.clock ? this.clock() : performance.now() / 1000 }

  private tick = () => { this.raf = requestAnimationFrame(this.tick); this.frame() }
  /** Draws one frame. The film calls this itself, one step at a time. */
  frame() {
    const now = this.time(), dt = Math.min(0.033, Math.max(0.001, now - this.last)); this.last = now
    if (this.drift && this.free && !this.held) this.aim = this.clamp({ ...this.aim, x: this.w / 2 + Math.sin(now * 0.12) * this.w * this.drift })
    const pull = (k: keyof Cam, stiff: number, damp: number) => { this.vel[k] += ((this.aim[k] - this.cam[k]) * stiff - this.vel[k] * damp) * dt; this.cam[k] += this.vel[k] * dt }
    if (this.calm) { this.cam = { ...this.aim }; this.tilt.tx = this.tilt.ty = 0; this.drift = 0 } else { pull('x', 34, 11.5); pull('y', 34, 11.5); pull('s', 30, 11) }
    this.tilt.x += (this.tilt.tx - this.tilt.x) * dt * 5; this.tilt.y += (this.tilt.ty - this.tilt.y) * dt * 5
    for (const b of this.bodies.values()) this.live(b, now, dt)
    this.paint(now); this.onFrame?.()
  }
  private live(b: Body, now: number, dt: number) {
    const age = now - b.born, up = b.a.awake && !b.a.sold && b.parts && b.a.mask ? 1 : 0, here = this.focus === b.a.id ? 1 : 0
    b.upV += ((up - b.up) * 120 - b.upV * 12) * dt; b.up += b.upV * dt
    b.focus += (here - b.focus) * Math.min(1, dt * 6)
    b.hopV -= 1500 * dt; b.hop += b.hopV * dt
    if (b.hop < 0) { b.hop = 0; if (b.hopV < -120) { b.leanV += (Math.random() - 0.5) * 1.4; b.hopV = -b.hopV * 0.3 } else b.hopV = 0 }
    b.leanV += (-b.lean * 160 - b.leanV * 9) * dt; b.lean += b.leanV * dt
    const target = LOOKS[b.a.never ? 'scared' : !b.a.awake ? 'asleep' : age < 0.35 ? 'asleep' : age < 1.1 ? 'shocked' : b.mood]
    for (const k of Object.keys(target) as (keyof Look)[]) b.look[k] += (target[k] - b.look[k]) * Math.min(1, dt * 13)
    b.talk += (b.talkTo - b.talk) * Math.min(1, dt * 26)
    if (now > b.blinkAt) { b.blink = Math.sin(Math.min(1, (now - b.blinkAt) / 0.16) * Math.PI); if (now > b.blinkAt + 0.16) { b.blink = 0; b.blinkAt = now + 1.8 + Math.random() * 4.5 } }
    if (b.a.sold && b.gone < 1) b.gone = Math.min(1, b.gone + dt / 1.5)

    // Eyes follow the pointer when it is near, the buyer when spoken to, and otherwise wander to each other.
    const f = b.a.face, mid = this.screen((f.left.x + f.right.x) / 2, (f.left.y + f.right.y) / 2)
    let lx = 0, ly = 0
    if (here) { lx = this.tilt.x * 0.5; ly = 0.35 }
    else if (this.pointer && Math.hypot(this.pointer.x - mid.x, this.pointer.y - mid.y) < 420) { const d = Math.max(60, Math.hypot(this.pointer.x - mid.x, this.pointer.y - mid.y)); lx = (this.pointer.x - mid.x) / d; ly = (this.pointer.y - mid.y) / d }
    else {
      if (now > b.glance.until) { const a = Math.random() * 6.3; b.glance = { x: Math.cos(a) * 0.9, y: Math.sin(a) * 0.5 + 0.15, until: now + 0.9 + Math.random() * 2.4 } }
      lx = b.glance.x; ly = b.glance.y
    }
    const kick = { x: b.leanV * 14 - this.vel.x * 0.012, y: -b.hopV * 0.12 }
    b.balls.forEach((e, i) => roll(e, { x: lx, y: ly }, b.look.pupil, { x: kick.x * (i ? 0.85 : 1), y: kick.y }, dt))
  }

  private paint(now: number) {
    const g = this.g; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    g.fillStyle = '#1b1a7a'; g.fillRect(0, 0, this.vw, this.vh)
    if (!this.photo) return
    const o = this.screen(0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(this.photo, o.x, o.y, this.w * o.s, this.h * o.s)
    const foot = o.y + this.h * o.s, side = o.x + this.w * o.s
    const flip = (x: number, y: number, sx: number, sy: number) => { g.save(); g.translate(x, y); g.scale(sx, sy); g.drawImage(this.photo!, 0, 0, this.w * o.s, this.h * o.s); g.restore() }
    if (foot < this.vh) flip(o.x, foot * 2 - o.y, 1, -1) // past an edge: the photo, mirrored
    if (o.y > 0) flip(o.x, o.y, 1, -1)
    if (o.x > 0) flip(o.x, o.y, -1, 1)
    if (side < this.vw) flip(side * 2 - o.x, o.y, -1, 1)
    const list = [...this.bodies.values()].sort((a, b) => (b.a.box.x1 - b.a.box.x0) * (b.a.box.y1 - b.a.box.y0) - (a.a.box.x1 - a.a.box.x0) * (a.a.box.y1 - a.a.box.y0) + (a.focus - b.focus) * 1e9)
    for (const b of list) {
      if (!b.parts || (b.a.mask ?? null) !== b.maskUrl) this.build(b)
      if (b.parts?.under && b.up > 0.02) this.piece(b, b.parts.under, 0, 0, Math.min(1, b.up * 3))
      if (b.gone > 0 && b.parts) this.piece(b, b.parts.ghost, 0, 0, Math.min(1, b.gone * 4))
    }
    // Whoever is being spoken to stands in the light; the rest wait behind.
    const dim = Math.max(0, ...list.map(b => b.focus)), star = dim > 0.01 ? list.reduce((a, b) => (b.focus > a.focus ? b : a)) : null
    for (const b of list) if (b.gone < 1 && b !== star) this.thing(b, now)
    if (star) { g.fillStyle = `rgba(16,10,50,${dim * 0.58})`; g.fillRect(0, 0, this.vw, this.vh); if (star.gone < 1) this.thing(star, now); if (star.gone > 0 && star.parts) this.piece(star, star.parts.ghost, 0, 0, Math.min(1, star.gone * 4)) }
  }
  private building = new Set<string>()
  private build(b: Body) {
    const url = b.a.mask ?? null, key = b.a.id + url
    if (this.building.has(key) || !this.photo) return
    this.building.add(key)
    const f = b.a.face, photo = this.photo, make = (m: HTMLImageElement | null) => { b.parts = makeParts(photo, m, b.a.box, { x: (f.left.x + f.right.x) / 2, y: (f.left.y + f.right.y) / 2 }, f.eye / 2, this.w); if (url && b.up < 0.1 && this.time() - b.born > 0.4) b.hopV = 200 }
    b.maskUrl = url
    if (url) loadImage(url).then(make, () => make(null)).finally(() => this.building.delete(key)); else { make(null); this.building.delete(key) }
  }
  private pose(b: Body, z: number) {
    // Things stand on their feet: they lean and hop about the middle of their bottom edge.
    const q = b.a.box, foot = this.screen((q.x0 + q.x1) / 2, q.y1, z), fly = ease(b.gone) , g = this.g
    g.translate(foot.x, foot.y - b.hop * foot.s * (this.w / 1568)); g.rotate(b.lean * 0.22 + fly * 1.4)
    if (b.gone) { g.translate(0, -Math.pow(b.gone, 1.6) * this.vh * 1.5); g.scale(1 + fly * 0.5, 1 + fly * 0.5) }
    const squash = Math.max(-0.12, Math.min(0.12, b.hopV * 0.00016)); g.scale(foot.s * (1 - squash), foot.s * (1 + squash))
    return { fx: (q.x0 + q.x1) / 2, fy: q.y1 }
  }
  private piece(b: Body, c: HTMLCanvasElement, dx: number, dy: number, alpha: number) {
    const p = b.parts!, q = b.a.box, o = this.screen(q.x0 - p.pad, q.y0 - p.pad); this.g.save(); this.g.globalAlpha = alpha; this.g.drawImage(c, o.x + dx, o.y + dy, (c.width / p.k) * o.s, (c.height / p.k) * o.s); this.g.restore()
  }
  private thing(b: Body, now: number) {
    const g = this.g, p = b.parts, q = b.a.box, f = b.a.face, z = this.lift(b)
    const breathe = b.a.awake ? Math.sin(now * 2.1 + q.x0) * 0.004 : 0
    if (p && b.a.mask && b.up > 0.02) {
      const off = b.up * 0.007 * this.w + b.hop * 0.25, k = this.screen(0, 0).s
      this.piece(b, p.shade, (off - this.tilt.x * z * 0.5) * k, (off * 1.3 - this.tilt.y * z * 0.5) * k, 0.62 * b.up * (1 - b.gone))
      g.save(); const o = this.pose(b, z); g.scale(1 - breathe, 1 + breathe)
      g.globalAlpha = Math.min(1, b.up * 1.4); g.drawImage(p.cut, q.x0 - p.pad - o.fx, q.y0 - p.pad - o.fy, p.cut.width / p.k, p.cut.height / p.k); g.restore()
    }
    g.save()
    const o = this.pose(b, z); g.scale(1 - breathe, 1 + breathe)
    const pop = ease((now - b.born) / 0.3), r = (f.eye / 2) * (pop < 1 ? pop * (1 + Math.sin(pop * Math.PI) * 0.35) : 1)
    if (r > 0.5) {
      const skin = p?.skin ?? '#888', s = b.a.never ? Math.sin(now * 26) * f.eye * 0.02 : 0
      drawMouth(g, f.mouth.x - o.fx + s, f.mouth.y - o.fy, f.eye / 2 * Math.min(1, pop), b.look, b.talk)
      drawEye(g, f.left.x - o.fx + s, f.left.y - o.fy, r, -1, b.balls[0], b.look, skin, b.blink)
      drawEye(g, f.right.x - o.fx + s, f.right.y - o.fy, r, 1, b.balls[1], b.look, skin, b.blink)
    }
    g.restore()
  }
}
