import { useAction, useMutation } from 'convex/react'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { api } from '../convex/_generated/api'
import { D, Icon, why } from './bits'
import { KEY } from './me'
import type { S } from './Stall'

export function Qr({ text }: { text: string }) {
  const [svg, set] = useState('')
  useEffect(() => { QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1b1a7a', light: '#fffdf6' } }).then(set) }, [text])
  return <span className="qr" role="img" aria-label={`QR code for ${text}`} dangerouslySetInnerHTML={{ __html: svg }} />
}

export function Share({ s, slug, owner }: { s: S; slug: string; owner: boolean }) {
  const link = `${location.origin}/${slug}`, [done, setDone] = useState(false), [oops, setOops] = useState(''), [spot, setSpot] = useState(s.pickup ?? '')
  const open = useMutation(api.stalls.open), shop = useAction(api.pay.shop)
  const send = async () => { try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'My stall', url: link }); else { await navigator.clipboard.writeText(link); setDone(true); setTimeout(() => setDone(false), 1600) } } catch { /* closed the share sheet */ } }
  return (
    <div className="card share">
      <Qr text={link} />
      <button className="go" onClick={send}>{done ? 'Copied' : 'Send the link'}</button>
      {owner && <>
        <input className="line" value={spot} maxLength={120} placeholder="Pick-up spot" aria-label="Pick-up spot" onChange={e => setSpot(e.target.value)} onBlur={() => { if (spot !== s.pickup) open({ slug, key: KEY, pickup: spot }).catch(e => setOops(why(e))) }} />
        <div className="two"><a className="thin" href={`/${slug}/tags`}><Icon d={D.print} size={20} />Tags</a><a className="thin" href={`/${slug}?tv`}><Icon d={D.screen} size={20} />Big screen</a>
          {s.shop ? <span className="thin on">Shop plan on</span> : <button className="thin" onClick={() => shop({ slug, key: KEY }).then(u => { if (u) location.href = u }, e => setOops(why(e)))}>Shop ₹499/month</button>}</div>
      </>}
      {oops && <em role="alert">{oops}</em>}
    </div>
  )
}
