import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { rupees } from '../shared/money'

/** The display face has no rupee sign, so it is written with the marker pen. */
export const Rs = ({ n }: { n: number }) => <span className="rs" aria-label={rupees(n)}><i aria-hidden="true">₹</i><span aria-hidden="true">{rupees(n).slice(1)}</span></span>

/** A fluorescent shop star. The points are uneven, like ones cut by hand. */
const STAR = (() => { const n = 13, p: string[] = []; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2, r = i % 2 ? 39.5 : 49 - ((i * 7) % 5) * 0.9; p.push(`${(50 + Math.cos(a) * r).toFixed(1)}% ${(50 + Math.sin(a) * r).toFixed(1)}%`) } return `polygon(${p.join(',')})` })()

export function Star({ price, color = 'pink', label, onClick, style }: { price: number; color?: 'pink' | 'lemon' | 'orange'; label?: string; onClick?: () => void; style?: CSSProperties }) {
  const was = useRef(price), [old, setOld] = useState<number | null>(null)
  useEffect(() => { if (was.current !== price) { setOld(was.current); was.current = price; const t = setTimeout(() => setOld(null), 1500); return () => clearTimeout(t) } }, [price])
  const T = onClick ? 'button' : 'span'
  return (
    <T className={`star ${color}`} onClick={onClick} aria-label={label ?? rupees(price)} style={style}>
      <i style={{ clipPath: STAR }} key={price} className={old === null ? '' : 'slap'} />
      <b data-long={rupees(price).length > 6 ? 2 : rupees(price).length > 5 ? 1 : undefined}><Rs n={price} /></b>
      {old !== null && <s key={old}>{rupees(old)}</s>}
    </T>
  )
}

/** A cut-paper speech bubble with its tail at the bottom left. */
export function Bubble({ children, tone = 'thing', quiet }: { children: ReactNode; tone?: 'thing' | 'me'; quiet?: boolean }) {
  return <div className={`bubble ${tone}`} role={quiet ? undefined : 'status'}><span>{children}</span></div>
}

export const Icon = ({ d, size = 26 }: { d: string; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
export const D = {
  camera: 'M3 8.5h4l1.8-3h6.4l1.8 3h4v11H3zM12 17.2a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8z',
  back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18', sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11', mute: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5',
  send: 'M4 12h15M13 5.5L19.5 12 13 18.5', share: 'M12 15V4M8 7.5L12 3.5l4 4M5 12.5v7h14v-7', print: 'M7 8V3.5h10V8M7 17H4V8.5h16V17h-3M7 14h10v6.5H7z', eye: 'M3 3l18 18M10.5 6.2A9.6 9.6 0 0 1 21.5 12a12 12 0 0 1-2.6 3.3M6.3 7.6A12 12 0 0 0 2.5 12 9.8 9.8 0 0 0 15 17.7', moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z', sun: 'M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4', minus: 'M5.5 12h13', plus: 'M5.5 12h13M12 5.5v13', screen: 'M3 5h18v11.5H3zM8.5 20.5h7M12 16.5v4',
}

/** Minus, a number you can type into, plus. */
export function Money({ value, onChange, min = 1, max = 500000, label, icon }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string; icon?: string }) {
  const step = value >= 20000 ? 500 : value >= 5000 ? 250 : value >= 1000 ? 100 : value >= 300 ? 50 : 10
  const [empty, setEmpty] = useState(false), hold = useRef(0), now = useRef(value); now.current = value
  const text = empty ? '' : new Intl.NumberFormat('en-IN').format(value)
  const go = (d: number) => onChange(Math.max(min, Math.min(max, Math.round((now.current + d * step) / step) * step)))
  const press = (d: number) => { go(d); let wait = 340; const again = () => { go(d); wait = Math.max(55, wait * 0.78); hold.current = window.setTimeout(again, wait) }; hold.current = window.setTimeout(again, wait) }
  const off = () => clearTimeout(hold.current); useEffect(() => off, [])
  const btn = (d: number) => ({ onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); press(d) }, onPointerUp: off, onPointerLeave: off, onPointerCancel: off, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(d) } } })
  return (
    <div className="money" role="group" aria-label={label}>
      <button type="button" aria-label="Less" {...btn(-1)}><Icon d={D.minus} /></button>
      <label>{icon && <Icon d={icon} size={20} />}<span className="rs"><i>₹</i></span><input aria-label={label} inputMode="numeric" value={text} style={{ width: `${Math.max(2, text.length) * 0.6 + 0.35}em` }}
        onFocus={e => e.target.select()} onChange={e => { const t = e.target.value.replace(/\D/g, '').slice(0, 6); setEmpty(!t); if (t) onChange(Math.min(max, Number(t))) }} onBlur={() => { setEmpty(false); if (value < min) onChange(min) }} onKeyDown={e => { if (e.key === 'Enter' && !e.currentTarget.form) e.currentTarget.blur() }} /></label>
      <button type="button" aria-label="More" {...btn(1)}><Icon d={D.plus} /></button>
    </div>
  )
}

const WHY: Record<string, string> = {
  sold: 'Just sold!', shut: 'Stall is shut', asleep: 'It is asleep', wait: 'Let it answer', spent: 'Out of breath for today', closed: 'Out of breath for today', 'already pinned': 'Your money is already on it',
  'not charged': 'Card said no. Try the next one', 'bad photo': 'Try another photo', gone: 'That one is gone', 'no till': 'The till is shut',
}
/** The few words shown when something did not work. */
export function why(e: unknown): string {
  const d = (e as { data?: unknown })?.data
  if (typeof d === 'string') return WHY[d] ?? 'Try again'
  if (d && typeof d === 'object' && (d as { kind?: string }).kind === 'RateLimited') return 'Slow down a little'
  return navigator.onLine ? 'Try again' : 'No internet'
}
