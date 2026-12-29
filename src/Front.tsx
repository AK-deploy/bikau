import { useMutation, useQuery } from 'convex/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../convex/_generated/api'
import type { Id } from '../convex/_generated/dataModel'
import { go } from './App'
import { Bubble, D, Icon, Star, why } from './bits'
import { useGossip } from './gossip'
import { useBand } from './useBand'
import { KEY } from './me'
import { actorsOf } from './Stall'
import { send, shrink } from './upload'
import { useStage } from './useStage'
import { unlock } from './voice'
import { Mute } from './Mute'
import { peek, unpeek } from './peek'

const COLORS = ['pink', 'lemon', 'orange'] as const

/** The front page is a stall that is already awake. Tap a thing to haggle, or wake up your own. */
export function Front() {
  const s = useQuery(api.stalls.get, { slug: 'van', key: KEY })
  const actors = useMemo(() => actorsOf(s?.things ?? []), [s?.things])
  const { ref, stage, ready, At, talk, room } = useStage(s?.w ?? 0, s?.h ?? 0, s?.fine ?? null, actors)
  const [busy, setBusy] = useState(false), [oops, setOops] = useState('')
  const copy = useMutation(api.stalls.copy), file = useRef<HTMLInputElement>(null)
  const up = useUpload(setBusy, setOops)
  const line = useGossip(s?.things, s?.gossip, ready && !busy, talk, id => stage.current?.glanceAt(id), id => stage.current?.mood(id, 'calm'))
  useBand(s?.things, ready && !busy, !!line)
  useEffect(() => { room(76, innerWidth < 700 ? 210 : 150); if (stage.current) stage.current.drift = innerWidth < innerHeight ? 0.2 : 0 }, [ready])

  const meet = useCallback(async (id: string | null) => {
    if (!id || busy || !s) return
    const t = s.things.find(x => x.id === id); if (!t?.awake) return
    unlock(); stage.current?.jump(id); stage.current?.visit(id); setBusy(true)
    try { go(`/${await copy({ slug: 'van', key: KEY })}?meet=${t.n}`) } catch (e) { setOops(why(e)); setBusy(false); stage.current?.home() }
  }, [busy, s, copy, stage])
  useEffect(() => { if (stage.current) stage.current.onTap = meet }, [meet, ready, stage])

  return (
    <main className="view front" data-ready={ready || undefined}>
      <canvas ref={ref} className="stage" aria-hidden="true" />
      <header><a className="logo" href="/">Bikau</a><Mute /></header>
      {ready && !busy && s?.things.filter(t => !t.never && t.awake && !t.sold).map(t => (
        <At key={t.id} id={t.id} spot="star" className={line?.id === t.id ? 'hush' : ''}><Star price={t.ask} color={COLORS[t.n % 3]} label={`Haggle with the ${t.name}`} onClick={() => meet(t.id)} /></At>
      ))}
      {ready && !busy && line && <At key={line.key} id={line.id} spot="say"><Bubble quiet>{line.says}</Bubble></At>}
      <section className="pitch">
        <h1>Your old stuff sells itself</h1>
        <button className="go" disabled={busy} onClick={() => { unlock(); file.current?.click() }}><Icon d={D.camera} size={34} />Wake up my stuff</button>
        <input ref={file} hidden type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) up(f) }} />
        {oops && <p className="oops" role="alert">{oops}</p>}
      </section>
    </main>
  )
}

export function useUpload(setBusy: (b: boolean) => void, setOops: (s: string) => void) {
  const url = useMutation(api.stalls.uploadUrl), create = useMutation(api.stalls.create)
  return async (f: Blob) => {
    setBusy(true); setOops(''); peek(f)
    try {
      const p = await shrink(f).catch(() => { throw { data: 'bad photo' } })
      const [photo, fine] = await Promise.all([p.look, p.fine].map(async x => (x ? ((await send(await url({ visitor: KEY }), x.blob)) as Id<'_storage'>) : undefined)))
      go('/' + await create({ photo: photo!, fine, w: p.look.w, h: p.look.h, key: KEY }))
    } catch (e) { unpeek(true); setOops(why(e)); setBusy(false) }
  }
}
