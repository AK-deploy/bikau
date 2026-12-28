import { useAction, useMutation } from 'convex/react'
import { useEffect, useRef, useState } from 'react'
import { api } from '../convex/_generated/api'
import type { Id } from '../convex/_generated/dataModel'
import { rupees } from '../shared/money'
import { D, Icon, Money, Rs, why } from './bits'
import { KEY } from './me'
import type { S, T } from './Stall'

/** Before the stall opens: the price on the sticker, and the secret one under it. */
export function Setup({ t, slug, done }: { t: T; slug: string; done: () => void }) {
  const edit = useMutation(api.stalls.edit), [ask, setAsk] = useState(t.ask), [floor, setFloor] = useState(t.floor ?? t.ask), [oops, setOops] = useState(''), later = useRef(0)
  const write = (v: { ask?: number; floor?: number; awake?: boolean }) => edit({ slug, key: KEY, thing: t.id, ...v }).catch(e => setOops(why(e)))
  const soon = (v: { ask?: number; floor?: number }) => { clearTimeout(later.current); later.current = window.setTimeout(() => write(v), 350) }
  useEffect(() => { if (t.floor !== null) setFloor(t.floor) }, [t.floor])
  if (t.never) return <div className="card"><p>Not for sale</p></div>
  return (
    <div className="card">
      {t.awake ? <>
        <p>{t.name}</p>
        <Money value={ask} label="Price" min={50} onChange={n => { setAsk(n); soon({ ask: n }) }} />
        <div className="secret"><Icon d={D.eye} size={22} /><span>Secret lowest</span><Money value={floor} label="Secret lowest price" min={50} max={ask} onChange={n => { setFloor(n); soon({ ask, floor: n }) }} /></div>
        <div className="two"><button className="thin" onClick={() => write({ awake: false })}><Icon d={D.moon} size={20} />Keep it</button><button className="go small" onClick={done}>Done</button></div>
      </> : <button className="go" onClick={() => write({ awake: true })}>Sell this too</button>}
      {oops && <em role="alert">{oops}</em>}
    </div>
  )
}

/** Offers pinned to one thing. Selling charges one hold and gives the others back. */
export function Till({ t, s, slug }: { t: T; s: S; slug: string }) {
  const sell = useAction(api.pay.sell), refuse = useAction(api.pay.refuse), [busy, setBusy] = useState<string | null>(null), [oops, setOops] = useState('')
  const run = async (id: string, f: () => Promise<unknown>) => { setBusy(id); setOops(''); try { await f() } catch (e) { setOops(why(e)) } finally { setBusy(null) } }
  if (t.never) return <div className="card"><p>Not for sale</p></div>
  if (t.sold) { const h = s.holds.find(x => x.thing === t.id && x.state === 'charged'); return <div className="card"><p>{h?.who} paid {rupees(t.sold.price)}</p>{h?.code && <><output className="code">{h.code}</output><small>Ask for this code</small></>}</div> }
  const holds = s.holds.filter(h => h.thing === t.id && h.state === 'held').sort((a, b) => b.price - a.price)
  return (
    <div className="card">
      {holds.length ? holds.map((h, i) => (
        <div className="row" key={h.id}>
          <b>{h.mine ? 'You' : h.who}</b>
          <button className={i ? 'go small second' : 'go'} disabled={!!busy} onClick={() => run(h.id, () => sell({ slug, key: KEY, hold: h.id as Id<'holds'> }))}>{busy === h.id ? 'Charging' : <>Sell for <Rs n={h.price} /></>}</button>
          <button className="round" aria-label={`Say no to ${h.who}`} disabled={!!busy} onClick={() => run(h.id, () => refuse({ slug, key: KEY, hold: h.id as Id<'holds'> }))}><Icon d={D.close} /></button>
        </div>
      )) : <p>{t.talking ? `${t.talking} haggling now` : 'No offers yet'}</p>}
      {oops && <em role="alert">{oops}</em>}
    </div>
  )
}
