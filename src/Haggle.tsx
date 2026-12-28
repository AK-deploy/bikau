import { useAction, useMutation } from 'convex/react'
import { useEffect, useState } from 'react'
import { api } from '../convex/_generated/api'
import type { Id } from '../convex/_generated/dataModel'
import { rupees } from '../shared/money'
import { D, Icon, Money, Rs, why } from './bits'
import { KEY, recall, save } from './me'
import type { H, S, T } from './Stall'

const OPENERS = ['Any damage?', 'I’ll take you everywhere', 'Student hoon yaar']

export function Haggle({ t, h, s, slug, beBoss }: { t: T; h: H | null; s: S; slug: string; beBoss: (() => void) | null }) {
  const start = Math.round((t.ask * 0.75) / 50) * 50 || t.ask
  const [offer, setOffer] = useState(start), [words, setWords] = useState(''), [name, setName] = useState(recall('bikau-name') ?? ''), [oops, setOops] = useState(''), [busy, setBusy] = useState(false)
  const say = useMutation(api.haggles.say), hold = useAction(api.pay.hold), takeBack = useAction(api.pay.takeBack)
  const mine = s.holds.find(x => x.thing === t.id && x.mine && (x.state === 'held' || x.state === 'charged'))
  const run = async (f: () => Promise<unknown>) => { setBusy(true); setOops(''); try { await f() } catch (e) { setOops(why(e)) } finally { setBusy(false) } }
  // When the price drops to what was typed, the box follows it down: nobody pays more than they need to.
  useEffect(() => { if (h && offer > h.price) setOffer(h.price) }, [h?.price])

  if (t.sold) return <div className="card">{t.sold.mine && mine ? <><p>Yours for {rupees(t.sold.price)}</p><output className="code" aria-label="Pick-up code">{mine.code}</output><small>{s.pickup || 'Show this to collect'}</small></> : <p>Sold for {rupees(t.sold.price)}</p>}</div>
  if (t.never || !t.awake) return <div className="card"><p>{t.never ? 'Not for sale' : 'Fast asleep'}</p></div>
  if (mine) return (
    <div className="card">
      <p>{rupees(mine.price)} held{mine.card ? `, card ${mine.card}` : ''}</p>
      {beBoss && <button className="go" onClick={beBoss}>Now be the owner</button>}
      <button className="thin" disabled={busy} onClick={() => run(() => takeBack({ key: KEY, hold: mine.id }))}>Take it back</button>
      {oops && <em role="alert">{oops}</em>}
    </div>
  )

  const pay = (card: 'test' | 'mine') => run(async () => {
    save('bikau-name', name)
    const r = await hold({ key: KEY, haggle: h!.id as Id<'haggles'>, who: name || 'Someone', card })
    if (r.url) location.href = r.url; else if (!r.ok) setOops('Card said no')
  })
  if (h?.agreed && !h.thinking) return (
    <form className="card" onSubmit={e => { e.preventDefault(); pay('test') }}>
      <input className="line" value={name} maxLength={24} placeholder="Your name" aria-label="Your name" autoComplete="given-name" onChange={e => setName(e.target.value)} />
      {/* The full sticker price needs nobody's yes: it is charged at once, and the button says so. */}
      <button className="go" disabled={busy}>{h.price >= t.ask ? <>Buy me, <Rs n={h.price} /></> : <>Pin <Rs n={h.price} /> on me</>}</button>
      <small>{h.price >= t.ask ? 'Charged now' : 'Held, not charged'}. Test card</small>
      <button type="button" className="thin" disabled={busy} onClick={() => pay('mine')}>Type a card</button>
      {oops && <em role="alert">{oops}</em>}
    </form>
  )

  const waiting = !!h?.thinking || busy
  const speak = (text: string, withOffer: boolean) => run(async () => { setWords(''); try { await say({ slug, key: KEY, thing: t.id, words: text, ...(withOffer ? { offer } : {}) }) } catch (e) { setWords(text); throw e } })
  return (
    <form className="card" onSubmit={e => { e.preventDefault(); if (!waiting) speak(words, true) }}>
      {!h?.lines.length && <div className="chips">{OPENERS.map(o => <button key={o} type="button" disabled={waiting} onClick={() => speak(o, false)}>{o}</button>)}</div>}
      <div className="talk"><input className="line" value={words} maxLength={280} placeholder="Sweet-talk me" aria-label={`Say something to the ${t.name}`} enterKeyHint="send" onChange={e => setWords(e.target.value)} />{words.trim() && <button type="button" className="round" aria-label="Just say it" disabled={waiting} onClick={() => speak(words, false)}><Icon d={D.send} /></button>}</div>
      <div className="bid"><Money value={offer} onChange={setOffer} max={h?.price ?? t.ask} label="Your offer" /><button className="go" disabled={waiting}>Offer</button></div>
      {oops && <em role="alert">{oops}</em>}
    </form>
  )
}
