import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Material, Mood } from '../shared/faces'
import { Stage, type Actor } from './stage'
import { speak } from './voice'

type Spot = 'star' | 'say' | 'pin' | 'heart'
type Pinned = { el: HTMLElement; id: string; spot: Spot; n: number; w: number; h: number }
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Owns the canvas and keeps HTML words standing beside the things they belong to. */
export function useStage(w: number, h: number, photo: string | null, actors: Actor[]) {
  const ref = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), pins = useRef(new Set<Pinned>()), [ready, setReady] = useState(false)
  const top = useRef(70), low = useRef(0)
  useLayoutEffect(() => {
    if (!ref.current || !w) return
    const s = new Stage(ref.current, w, h); stage.current = s; (window as unknown as { stage: Stage }).stage = s
    s.calm = calm()
    s.onFrame = () => {
      const { w: vw, h: vh } = s.size
      for (const p of pins.current) {
        const q = s.where(p.id); if (!q) { p.el.style.opacity = '0'; continue }
        const st = p.el.style, wide = p.w, tall = p.h; let x = 0, y = 0, on = q.awake
        const small = Math.min(1, Math.max(p.w > 120 ? 0.62 : 0.78, (q.x1 - q.x0) / (p.w * 1.6)))
        if (p.spot === 'star') {
          const here = s.focus === p.id, floor = vh - low.current - tall - 6, right = q.temple + q.eye * 0.62, left = q.cheek - q.eye * 0.62 - wide, k = here ? 1.15 : small
          y = Math.min(floor, Math.max(top.current - 8, q.brow.y + (here ? q.eye * 0.15 : -tall * 0.62)))
          if (right + wide <= vw - 6) x = Math.max(6, right)
          else if (!here && q.brow.y - tall > top.current) { x = vw - wide - 6; y = q.brow.y - tall * 1.02 } // no room to its right: over its head
          else if (left >= 6) x = left // or the other side
          else { x = Math.min(vw - wide - 6, Math.max(6, right)); if (x < q.temple + q.eye * 0.5) y = here ? vh - low.current - tall * 0.5 : Math.min(floor, q.mouth.y + q.eye * 0.45) } // no room beside the eyes at all: stick to the card, or sit under the mouth
          if (q.x1 < 10 || q.x0 > vw - 10) on = 0
          st.transform = `translate(${x}px,${y}px) scale(${on * k})`; st.opacity = String(on * (1 - Math.min(1, q.gone * 5))); st.visibility = on < 0.05 || q.gone > 0.2 ? 'hidden' : 'visible'; continue
        }
        if (p.spot === 'pin') { x = Math.min(vw - wide - 8, Math.max(8, (q.x0 + q.x1) / 2 - wide / 2)); y = Math.min(vh - low.current - tall - 8, Math.max(top.current, q.y1 - tall * 0.6)) - p.n * tall * 0.86; st.transform = `translate(${x}px,${y}px)`; st.opacity = '1'; continue }
        if (p.spot === 'heart') { st.transform = `translate(${Math.min(vw - wide - 12, Math.max(12, q.mouth.x - wide / 2))}px,${Math.min(vh - low.current - tall - 10, Math.max(top.current, q.mouth.y - q.eye * 0.8 - tall / 2))}px)`; st.opacity = String(Math.min(1, Math.max(0, q.gone * 3 - 1.6))); continue }
        // Speech: over the eyes if there is room, else under the mouth, never off the screen.
        const over = q.brow.y - tall - 20, under = q.mouth.y + q.eye * 0.7 + 14, up = over >= top.current || under + tall > vh - low.current - 8
        x = Math.min(vw - wide - 10, Math.max(10, q.mouth.x - wide * 0.38)); y = up ? Math.max(top.current, over) : under
        st.transform = `translate(${x}px,${y}px)`; st.opacity = String(on)
        st.setProperty('--tail', `${Math.min(wide - 34, Math.max(22, q.mouth.x - x - 8))}px`); p.el.dataset.tail = up ? 'down' : 'up'
      }
    }
    if (photo) s.setPhoto(photo).then(() => setReady(true), () => setReady(false))
    return () => { s.destroy(); stage.current = null }
    // A new photo or size is a new stage.
  }, [w, h, photo])
  useEffect(() => { stage.current?.setActors(actors) }, [actors, ready])

  /** Words that belong to a thing. */
  const At = useCallback(function At({ id, spot, n = 0, children, className, style }: { id: string; spot: Spot; n?: number; children: ReactNode; className?: string; style?: CSSProperties }) {
    const el = useRef<HTMLDivElement>(null)
    useLayoutEffect(() => {
      const e = el.current!, p: Pinned = { el: e, id, spot, n, w: e.offsetWidth, h: e.offsetHeight }, ro = new ResizeObserver(() => { p.w = e.offsetWidth; p.h = e.offsetHeight })
      ro.observe(e); pins.current.add(p); return () => { ro.disconnect(); pins.current.delete(p) }
    }, [id, spot, n])
    return <div ref={el} className={`at at-${spot} ${className ?? ''}`} style={{ opacity: 0, ...style }}>{children}</div>
  }, [])

  const hush = useRef<(() => void) | null>(null)
  /** Babble a line in the thing's own material, with its mouth and mood. */
  const talk = useCallback((t: { id: string; material: string; size: number }, line: string, mood: Mood = 'smug', volume = 0.8, onEnd?: () => void) => {
    hush.current?.(); stage.current?.mood(t.id, mood)
    hush.current = speak(line, { material: t.material as Material, size: t.size, mood, volume, onMouth: o => stage.current?.mouth(t.id, o), onEnd: () => { stage.current?.mouth(t.id, 0); onEnd?.() } })
    return hush.current
  }, [])
  useEffect(() => () => hush.current?.(), [])
  return { ref, stage, ready, At, talk, room: (t: number, b: number, l = 0, r = 0) => { top.current = t; low.current = b; stage.current?.inset({ top: t, bottom: b, left: l, right: r }) } }
}
