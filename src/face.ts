// Googly eyes and a marker-pen mouth, drawn fresh every frame. All sizes are in eye radii, so a tin and a van get the same face.
import type { Mood } from '../shared/faces'

export type Look = { lid: number; slant: number; under: number; pupil: number; curve: number; open: number; wide: number }
//                       upper lid     lid tilt        lower lid    pupil size     smile(+)      open         mouth width
export const LOOKS: Record<Mood | 'calm' | 'asleep' | 'scared', Look> = {
  calm:     { lid: 0.08, slant: 0,     under: 0,    pupil: 0.56, curve: 0.55,  open: 0.05, wide: 1 },
  smug:     { lid: 0.42, slant: 0.12,  under: 0.12, pupil: 0.54, curve: 0.7,   open: 0.05, wide: 0.95 },
  hurt:     { lid: 0.2,  slant: -0.42, under: 0.05, pupil: 0.66, curve: -0.6,  open: 0.12, wide: 0.75 },
  laughing: { lid: 0.12, slant: -0.1,  under: 0.42, pupil: 0.58, curve: 1,     open: 0.75, wide: 1.25 },
  shocked:  { lid: 0,    slant: 0,     under: 0,    pupil: 0.32, curve: 0,     open: 0.9,  wide: 0.6 },
  sulking:  { lid: 0.4,  slant: 0.42,  under: 0.05, pupil: 0.54, curve: -0.75, open: 0.02, wide: 0.8 },
  tempted:  { lid: 0.12, slant: 0,     under: 0.05, pupil: 0.72, curve: 0.35,  open: 0.2,  wide: 0.7 },
  melting:  { lid: 0.2,  slant: -0.3,  under: 0.22, pupil: 0.76, curve: 0.9,   open: 0.25, wide: 1 },
  bored:    { lid: 0.52, slant: 0,     under: 0.08, pupil: 0.5,  curve: -0.08, open: 0.02, wide: 0.9 },
  asleep:   { lid: 1,    slant: 0,     under: 0,    pupil: 0.5,  curve: 0.2,   open: 0.1,  wide: 0.4 },
  scared:   { lid: 0,    slant: -0.3,  under: 0,    pupil: 0.3,  curve: -0.5,  open: 0.4,  wide: 0.9 },
}

export type Eyeball = { x: number; y: number; vx: number; vy: number }   // the loose pupil, in eye radii from the centre

/** A pupil is a loose disc in a plastic dome: it is pulled down, it is drawn to what it looks at, and it rattles. */
export function roll(e: Eyeball, look: { x: number; y: number }, pupil: number, kick: { x: number; y: number }, dt: number) {
  const room = 0.9 - pupil, k = 90, damp = 9
  e.vx += ((look.x * room - e.x) * k - e.vx * damp + kick.x) * dt
  e.vy += ((look.y * room - e.y) * k - e.vy * damp + kick.y + 2) * dt
  e.x += e.vx * dt; e.y += e.vy * dt
  const d = Math.hypot(e.x, e.y)
  if (d > room) { const nx = e.x / d, ny = e.y / d, v = e.vx * nx + e.vy * ny; e.x = nx * room; e.y = ny * room; if (v > 0) { e.vx -= 1.5 * v * nx; e.vy -= 1.5 * v * ny } }
}

export function drawEye(g: CanvasRenderingContext2D, x: number, y: number, r: number, side: -1 | 1, ball: Eyeball, l: Look, skin: string, blink: number) {
  g.save(); g.translate(x, y)
  // The plastic dome: a soft shadow on the thing, a white cup, a moulded rim.
  g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = r * 0.35; g.shadowOffsetY = r * 0.14
  const cup = g.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r)
  cup.addColorStop(0, '#ffffff'); cup.addColorStop(0.75, '#f4f3ee'); cup.addColorStop(1, '#c9c6bd')
  g.fillStyle = cup; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.restore()

  g.save(); g.beginPath(); g.arc(0, 0, r * 0.985, 0, 7); g.clip()
  const pr = l.pupil * r
  g.fillStyle = 'rgba(0,0,0,.16)'; g.beginPath(); g.arc(ball.x * r + r * 0.03, ball.y * r + r * 0.07, pr, 0, 7); g.fill()
  g.fillStyle = '#0c0a10'; g.beginPath(); g.arc(ball.x * r, ball.y * r, pr, 0, 7); g.fill()
  g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(ball.x * r - pr * 0.34, ball.y * r - pr * 0.4, pr * 0.2, 0, 7); g.fill()

  const lid = Math.max(l.lid, blink)
  if (lid > 0.02) {
    g.save(); g.rotate(-l.slant * side * (1 - blink * 0.6))
    const top = -r + lid * 2 * r
    g.fillStyle = skin; g.beginPath(); g.moveTo(-r * 1.6, -r * 1.7); g.lineTo(r * 1.6, -r * 1.7); g.lineTo(r * 1.6, top)
    g.quadraticCurveTo(0, top + r * 0.22 * (1 - lid * 0.4), -r * 1.6, top); g.closePath(); g.fill()
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = r * 0.09; g.beginPath(); g.moveTo(r * 1.6, top); g.quadraticCurveTo(0, top + r * 0.22 * (1 - lid * 0.4), -r * 1.6, top); g.stroke()
    g.restore()
  }
  if (l.under > 0.02) {
    const b = r - l.under * 1.6 * r
    g.fillStyle = skin; g.beginPath(); g.moveTo(-r * 1.6, r * 1.6); g.lineTo(r * 1.6, r * 1.6); g.lineTo(r * 1.6, b + r * 0.2); g.quadraticCurveTo(0, b - r * 0.3, -r * 1.6, b + r * 0.2); g.fill()
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = r * 0.07; g.stroke()
  }
  g.restore()
  // Gloss on the dome, over the lid too.
  const shine = g.createLinearGradient(-r * 0.5, -r, r * 0.2, r * 0.1)
  shine.addColorStop(0, 'rgba(255,255,255,.6)'); shine.addColorStop(0.5, 'rgba(255,255,255,0)')
  g.fillStyle = shine; g.beginPath(); g.ellipse(-r * 0.28, -r * 0.52, r * 0.46, r * 0.24, -0.5, 0, 7); g.fill()
  g.strokeStyle = 'rgba(20,16,30,.55)'; g.lineWidth = Math.max(0.8, r * 0.05); g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke()
  g.restore()
}

export function drawMouth(g: CanvasRenderingContext2D, x: number, y: number, r: number, l: Look, talk: number) {
  const w = r * 0.95 * l.wide, open = Math.min(1.15, l.open * (talk > 0.01 ? 0.45 : 1) + talk * 0.8), c = l.curve * r * 0.5, h = open * r * 0.95
  g.save(); g.translate(x, y); g.lineCap = 'round'; g.lineJoin = 'round'
  const line = Math.max(1.4, r * 0.15)
  if (h < r * 0.12) {
    g.beginPath(); g.moveTo(-w, -c * 0.5); g.quadraticCurveTo(0, c * 1.5, w, -c * 0.5)
    g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = line * 2.1; g.stroke()
    g.strokeStyle = '#15101c'; g.lineWidth = line; g.stroke()
  } else {
    const p = new Path2D(); p.moveTo(-w, -c * 0.4); p.quadraticCurveTo(0, c * 0.7 - h * 0.35, w, -c * 0.4); p.bezierCurveTo(w * 0.95, h * 0.9 + c * 0.6, -w * 0.95, h * 0.9 + c * 0.6, -w, -c * 0.4); p.closePath()
    g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = line * 2.1; g.stroke(p)
    g.fillStyle = '#3a0716'; g.fill(p)
    g.save(); g.clip(p); g.fillStyle = '#ff5a78'; g.beginPath(); g.ellipse(0, h * 0.72 + c * 0.45, w * 0.62, h * 0.42, 0, 0, 7); g.fill()
    if (l.curve > 0.6) { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-w, -c * 0.4 - 1); g.quadraticCurveTo(0, c * 0.7 - h * 0.35, w, -c * 0.4 - 1); g.lineTo(w, -c * 0.4 + h * 0.12); g.quadraticCurveTo(0, c * 0.7 - h * 0.1, -w, -c * 0.4 + h * 0.12); g.fill() }
    g.restore()
    g.strokeStyle = '#15101c'; g.lineWidth = line; g.stroke(p)
  }
  g.restore()
}
