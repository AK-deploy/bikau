import { useAction, useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { api } from '../convex/_generated/api'
import type { Id } from '../convex/_generated/dataModel'
import type { Mood } from '../shared/faces'
import { rupees, split } from '../shared/money'
import { go } from './App'
import { Bubble, D, Icon, Rs, Star, why } from './bits'
import { Cutter } from './cutting'
import { useGossip } from './gossip'
import { Haggle } from './Haggle'
import { KEY } from './me'
import { Mute } from './Mute'
import { Setup, Till } from './Owner'
import { Qr, Share } from './Share'
import type { Actor } from './stage'
import { send } from './upload'
import { useBand } from './useBand'
import { useStage } from './useStage'
import { unlock } from './voice'
import { unpeek } from './peek'

export type S = NonNullable<FunctionReturnType<typeof api.stalls.get>>
export type T = S['things'][number]
export type H = S['haggles'][number]
export type Hold = S['holds'][number]
const COLORS = ['pink', 'lemon', 'orange'] as const

export const actorsOf = (things: T[], local: Record<string, string> = {}): Actor[] =>
  things.map(t => ({ id: t.id, box: t.box, face: t.face, mask: local[t.id] ?? t.mask, awake: t.awake, never: t.never, sold: !!t.sold }))

export function Stall({ slug }: { slug: string }) {
  const s = useQuery(api.stalls.get, { slug, key: KEY }), copy = useMutation(api.stalls.copy), moving = useRef(false), [oops, setOops] = useState('')
  // A sample belongs to everybody: whoever walks in gets a copy of their own to buy from.
  const move = !!s?.sample && !new URLSearchParams(location.search).has('tv')
  useEffect(() => { if (!move || moving.current) return; moving.current = true; copy({ slug, key: KEY }).then(to => go('/' + to + location.search, true), e => setOops(why(e))) }, [move, slug, copy])
  if (oops) return <main className="view empty"><h1>{oops}</h1><button className="go" onClick={() => go('/')}>Start again</button></main>
  if (s === undefined || move) return <main className="view" aria-busy="true" />
  if (s === null) return <main className="view empty"><h1>No stall here</h1><button className="go" onClick={() => go('/')}>Wake up my stuff</button></main>
  return <Open key={slug} s={s} slug={slug} />
}

function Open({ s, slug }: { s: S; slug: string }) {
  const q = useMemo(() => new URLSearchParams(location.search), []), tv = q.has('tv')
  const [local, setLocal] = useState<Record<string, string>>({}), [picked, setPicked] = useState<string | null>(null), [boss, setBoss] = useState(!s.copy), [sharing, setSharing] = useState(false), [oops, setOops] = useState('')
  const actors = useMemo(() => actorsOf(s.things, local), [s.things, local])
  const { ref, stage, ready, At, talk, room } = useStage(s.w, s.h, s.fine, actors)
  const owner = s.owner && boss, looking = s.state === 'looking', thing = s.things.find(t => t.id === picked) ?? null
  const haggle = thing ? s.haggles.find(h => h.thing === thing.id) ?? null : null
  useCuts(s, slug, setLocal)
  useEffect(() => { if (ready || s.state === 'failed') unpeek() }, [ready, s.state])

  // Words and buttons take the bottom of the screen; the camera frames what is left.
  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { const e = panel.current; if (!e) return; const fit = () => room(tv ? 90 : 74, tv ? 60 : e.offsetHeight + 12); const o = new ResizeObserver(fit); o.observe(e); fit(); return () => o.disconnect() }, [ready, tv, s.w])

  const pick = useCallback((id: string | null) => {
    unlock(); setSharing(false); setOops('')
    const t = s.things.find(x => x.id === id) ?? null
    setPicked(t?.id ?? null); stage.current?.visit(t?.id ?? null)
    if (!t) { stage.current?.home(); return }
    stage.current?.jump(t.id)
    if (t.never) talk(t, t.line, 'shocked')
    else if (!t.sold && t.awake && !owner) { const h = s.haggles.find(x => x.thing === t.id), l = h?.lines.filter(x => x.by === 'thing').at(-1); talk(t, l?.says ?? t.line, (l?.mood as Mood) ?? 'laughing') }
  }, [s, owner, stage, talk])
  useEffect(() => { if (stage.current) stage.current.onTap = id => { if (!tv) pick(id) } }, [pick, ready, stage, tv])

  // Arriving from the front page: walk straight up to the thing that was tapped.
  const met = useRef(false)
  useEffect(() => { const n = q.get('meet'); if (!ready || met.current || n === null) return; met.current = true; const t = s.things.find(x => x.n === Number(n)); history.replaceState({}, '', '/' + slug); if (t) pick(t.id) }, [ready, q, s.things, pick, slug])

  // Back from Stripe's own page, paid or not.
  const back = useAction(api.pay.back)
  useEffect(() => { const id = q.get('paid'); if (id || q.has('back')) history.replaceState({}, '', '/' + slug); if (!id) return; back({ session: id }).catch(e => setOops(why(e))) }, [back, q, slug])

  // A new answer: say it out loud.
  const said = useRef(new Map(s.haggles.map(h => [h.id as string, h.lines.length])))
  useEffect(() => {
    for (const h of s.haggles) {
      const was = said.current.get(h.id) ?? 0, last = h.lines.at(-1); said.current.set(h.id, h.lines.length)
      const t = s.things.find(x => x.id === h.thing); if (!t) continue
      if (h.thinking) stage.current?.mood(t.id, 'tempted')
      if (h.lines.length > was && last?.by === 'thing' && picked === t.id) { talk(t, last.says, (last.mood as Mood) ?? 'smug'); if (h.agreed) stage.current?.jump(t.id, 520) }
    }
  }, [s.haggles, s.things, picked, talk, stage])

  // A sale: step back and watch it leave.
  const sold = useRef(new Set(s.things.filter(t => t.sold).map(t => t.id as string)))
  useEffect(() => { for (const t of s.things) if (t.sold && !sold.current.has(t.id)) { sold.current.add(t.id); talk(t, 'Bye bye bye!', 'laughing'); if (!tv) { setPicked(t.id); stage.current?.visit(t.id) } } }, [s.things, talk, stage, tv])

  // The big screen follows whoever is being haggled over right now.
  const live = tv ? s.heard.find(h => Date.now() - h.at < 25_000) ?? null : null, liveKey = live ? live.id + live.at : ''
  useEffect(() => {
    if (!tv) return
    if (!live) { stage.current?.home(); return }
    stage.current?.visit(live.thing); const t = s.things.find(x => x.id === live.thing); if (t && live.reply) talk(t, live.reply, (live.mood as Mood) ?? 'smug'); else if (t) stage.current?.mood(t.id, 'tempted')
    const h = setTimeout(() => stage.current?.home(), 25_000); return () => clearTimeout(h)
  }, [liveKey, tv])

  const chat = useGossip(s.things, s.gossip, ready && !looking && !thing && !live && !sharing, talk, id => stage.current?.glanceAt(id), id => stage.current?.mood(id, 'calm'))
  useBand(s.things, ready && s.state !== 'failed', !!chat || !!thing || !!live)
  const pinned = s.holds.filter(h => h.state === 'held').sort((a, b) => a.price - b.price), above = (h: Hold) => pinned.filter(x => x.thing === h.thing && x.price > h.price).length, earned = s.things.reduce((a, t) => a + (t.sold ? split(t.sold.price).owner : 0), 0)
  const last = haggle?.lines.filter(l => l.by === 'thing').at(-1), mine = haggle?.lines.filter(l => l.by === 'buyer').at(-1)
  // Its sticker is also a button: tapping it takes the thing at the price it wants now.
  const say = useMutation(api.haggles.say)
  const star = (t: T) => { if (owner || t.id !== picked) return pick(t.id); if (!haggle?.thinking && !haggle?.agreed) say({ slug, key: KEY, thing: t.id, words: '', offer: haggle?.price ?? t.ask }).catch(e => setOops(why(e))) }
  const shown = (t: T) => (owner || t.id !== picked ? t.ask : haggle?.price ?? t.ask)

  return (
    <main className={`view stall ${tv ? 'tv' : ''}`} data-ready={ready || undefined} data-state={s.state}>
      <canvas ref={ref} className="stage" aria-hidden="true" />
      <header>
        {thing || sharing ? <button className="round" aria-label="Back to the stall" onClick={() => { setSharing(false); pick(null) }}><Icon d={D.back} /></button> : <a className="logo" href="/">Bikau</a>}
        <div className="right">
          {owner && earned > 0 && <output className="till" aria-label="You have earned"><Rs n={earned} /></output>}
          {!tv && !looking && s.state === 'open' && !thing && <button className="round" aria-label="Share this stall" onClick={() => setSharing(x => !x)}><Icon d={D.share} /></button>}
          {!tv && <Mute />}
        </div>
      </header>

      {ready && s.things.map(t => !t.never && !t.sold && t.awake && (!thing || thing.id === t.id) && !sharing && (
        <At key={t.id} id={t.id} spot="star" className={t.id === picked ? 'front' : chat?.id === t.id || (live && live.thing !== t.id) ? 'hush' : ''}><Star price={live?.thing === t.id ? live.price : shown(t)} color={t.id === picked ? 'pink' : COLORS[t.n % 3]} label={owner ? `Change the ${t.name}` : t.id === picked ? `Take it at ${rupees(shown(t))}` : `Haggle with the ${t.name}`} onClick={() => star(t)} /></At>
      ))}
      {ready && !sharing && pinned.map((h, i) => (!thing || thing.id === h.thing) && !s.things.find(t => t.id === h.thing)?.sold && (
        <At key={h.id} id={h.thing} spot="pin" n={above(h)} className={`p${i % 3}`}><button className="note" onClick={() => pick(h.thing)}><b>{h.mine ? 'You' : h.who}</b> {rupees(h.price)}</button></At>
      ))}
      {ready && !sharing && s.things.map(t => t.sold && (!thing || thing.id === t.id) && (
        <At key={t.id} id={t.id} spot="heart">{thing && t.goodbye ? <p className="letter">{t.goodbye}</p> : <span className="sold">Sold</span>}</At>
      ))}

      {looking && s.things.slice(-1).map(t => <At key={t.id} id={t.id} spot="say"><Bubble>{t.line}</Bubble></At>)}
      {chat && <At key={chat.key} id={chat.id} spot="say"><Bubble quiet>{chat.says}</Bubble></At>}
      {thing?.never && <At key={'n' + thing.id} id={thing.id} spot="say"><Bubble>{thing.line}</Bubble></At>}
      {thing && !owner && !thing.never && !thing.sold && thing.awake && <At key={thing.id + (haggle?.lines.length ?? 0)} id={thing.id} spot="say"><Bubble>{haggle?.thinking ? <Dots /> : last?.says ?? thing.line}</Bubble></At>}
      {live && s.things.some(t => t.id === live.thing) && <At key={liveKey} id={live.thing} spot="say"><Bubble>{live.thinking ? <Dots /> : live.reply}</Bubble></At>}

      <div className="low" ref={panel}>
        {thing && !owner && mine?.says && !thing.sold && <div className={haggle?.thinking ? 'mine' : 'mine told'}><Bubble tone="me" quiet>{mine.says}</Bubble></div>}
        {live && (live.says || live.offer) && <Bubble tone="me" quiet>{live.says} {live.offer ? <b>{rupees(live.offer)}</b> : null}</Bubble>}
        {tv ? <aside className="scan"><Qr text={`${location.origin}/${slug}`} /><b>Come haggle with us</b></aside>
          : looking ? <p className="waking" role="status">{s.things.length ? `${s.things.length} awake` : 'Shh. Waking them up'}</p>
          : s.state === 'failed' ? <div className="card"><p>{s.why === 'empty' || s.why === 'refused' ? 'Nothing here to sell' : 'That did not work'}</p><button className="go" onClick={() => go('/')}>Try another photo</button></div>
          : sharing ? <Share s={s} slug={slug} owner={owner} />
          : thing && owner && s.state === 'ready' ? <Setup t={thing} slug={slug} done={() => pick(null)} />
          : thing && owner ? <Till t={thing} s={s} slug={slug} />
          : thing ? <Haggle key={thing.id} t={thing} h={haggle} s={s} slug={slug} beBoss={s.owner ? () => setBoss(true) : null} />
          : owner && s.state === 'ready' ? <OpenUp slug={slug} oops={setOops} opened={() => setSharing(true)} />
          : null}
        {oops && <p className="oops" role="alert">{oops}</p>}
      </div>
    </main>
  )
}

const Dots = () => <span className="dots" aria-label="Thinking"><i /><i /><i /></span>

function OpenUp({ slug, oops, opened }: { slug: string; oops: (s: string) => void; opened: () => void }) {
  const open = useMutation(api.stalls.open)
  return <button className="go" onClick={() => open({ slug, key: KEY }).then(opened, e => oops(why(e)))}>Open my stall</button>
}

/** Cuts the things out of the photo on the owner's device, shows each at once, and saves it for the buyers. */
function useCuts(s: S, slug: string, show: (f: (m: Record<string, string>) => Record<string, string>) => void) {
  const url = useMutation(api.stalls.uploadUrl), keep = useMutation(api.stalls.saveMask), [cutter, setCutter] = useState<Cutter | null>(null), ended = useRef(false)
  const need = s.owner && !s.copy && s.state !== 'failed' && (s.state === 'looking' || s.things.some(t => !t.mask)), photo = s.photo
  const begun = useRef(false), made = useRef(new Map<string, Blob>())
  useEffect(() => {
    if (!need || begun.current || !photo) return
    begun.current = true
    const save = async () => {
      await Promise.all([...made.current].map(async ([id, png]) => {
        try { await keep({ slug, key: KEY, thing: id as Id<'things'>, mask: (await send(await url({ visitor: KEY }), png)) as Id<'_storage'> }) } catch (e) { console.warn('cut-out not saved', e) }
      }))
    }
    fetch(photo).then(r => r.blob()).then(b => setCutter(new Cutter(b, (id, png) => { if (!png) return; made.current.set(id, png); const u = URL.createObjectURL(png); show(m => ({ ...m, [id]: u })) }, () => void save()))).catch(() => {})
  }, [need, photo, slug, url, keep, show])
  useEffect(() => {
    if (!cutter) return
    for (const t of s.things) if (!t.mask) cutter.add({ id: t.id, box: t.box, mid: { x: (t.face.left.x + t.face.right.x) / 2, y: (t.face.left.y + t.face.right.y) / 2 }, mouth: t.face.mouth })
    if (s.state !== 'looking' && !ended.current) { ended.current = true; cutter.last() }
  }, [cutter, s.things, s.state])
  useEffect(() => () => cutter?.stop(), [cutter])
}
