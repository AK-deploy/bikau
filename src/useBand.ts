import { useEffect, useRef } from 'react'
import type { Material } from '../shared/faces'
import { Band } from './band'

type T = { id: string; name: string; material: string; size: number; awake: boolean; never: boolean; sold: unknown }
/** The stall hums while it is open. It drops to a murmur when somebody talks. */
export function useBand(things: T[] | undefined, on: boolean, talking: boolean) {
  const band = useRef<Band | null>(null)
  useEffect(() => { band.current ??= new Band(); band.current.set((things ?? []).filter(t => t.awake && !t.never).map(t => ({ id: t.id, name: t.name, material: t.material as Material, size: t.size, gone: !!t.sold }))) }, [things])
  useEffect(() => { const b = band.current; if (!on || !b) return; b.start(); return () => b.stop() }, [on])
  useEffect(() => { band.current?.duck(talking) }, [talking])
}
