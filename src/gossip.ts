import { useEffect, useRef, useState } from 'react'
import type { Mood } from '../shared/faces'

type T = { id: string; n: number; material: string; size: number; never: boolean; sold: unknown; awake: boolean }
const guess = (s: string): Mood => (/\?$/.test(s) ? 'tempted' : /!$/.test(s) ? 'laughing' : /(no|never|not|don't|please)\b/i.test(s) ? 'hurt' : 'smug')

/** While nobody is haggling, the things talk to each other: one line at a time, round and round. */
export function useGossip(things: T[] | undefined, lines: { who: number; says: string }[] | undefined, on: boolean, talk: (t: T, line: string, mood?: Mood, volume?: number, onEnd?: () => void) => () => void, look: (id: string) => void, rest: (id: string) => void) {
  const [now, setNow] = useState<{ key: number; id: string; says: string } | null>(null), at = useRef(0), live = useRef({ things, lines, talk, look, rest })
  live.current = { things, lines, talk, look, rest }
  const some = !!lines?.length
  useEffect(() => {
    if (!on || !some) { setNow(null); return }
    let timer = 0, hush = () => {}
    const next = () => {
      const { things = [], lines = [], talk, look } = live.current
      for (let tries = 0; tries < lines.length; tries++) {
        const i = at.current++ % lines.length, g = lines[i], t = things.find(x => x.n === g.who)
        if (!t || t.sold || !t.awake) continue
        look(t.id); setNow({ key: at.current, id: t.id, says: g.says }); hush = talk(t, g.says, guess(g.says), 0.45); const calm = live.current.rest
        timer = window.setTimeout(() => { setNow(null); calm(t.id); timer = window.setTimeout(next, 500) }, 1500 + g.says.length * 55); return
      }
    }
    timer = window.setTimeout(next, 1100)
    return () => { clearTimeout(timer); hush() }
  }, [on, some])
  return now
}
