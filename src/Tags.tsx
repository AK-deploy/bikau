import { useQuery } from 'convex/react'
import { useEffect, useRef } from 'react'
import { api } from '../convex/_generated/api'
import { Star } from './bits'
import { drawEye, drawMouth, LOOKS } from './face'
import { KEY } from './me'
import { Qr } from './Share'
import type { T } from './Stall'
import { loadImage, makeParts } from './sticker'

/** Price tags to print, one for each thing: hang it on the real object and a passer-by can haggle with it. */
export function Tags({ slug }: { slug: string }) {
  const s = useQuery(api.stalls.get, { slug, key: KEY }); if (!s?.photo) return <main className="tags" aria-busy="true" />
  return (
    <main className="tags">
      <nav><a className="thin" href={`/${slug}`}>Back</a><button className="go small" onClick={() => print()}>Print</button></nav>
      {s.things.filter(t => !t.never && !t.sold && t.awake).map(t => (
        <article key={t.id}><Portrait t={t} photo={s.fine!} w={s.w} /><Star price={t.ask} /><p>{t.line}</p><div><Qr text={`${location.origin}/${slug}?meet=${t.n}`} /><b>Scan me. Haggle.</b></div></article>
      ))}
    </main>
  )
}

function Portrait({ t, photo, w }: { t: T; photo: string; w: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let on = true
    Promise.all([loadImage(photo), t.mask ? loadImage(t.mask) : null]).then(([p, m]) => {
      const c = ref.current; if (!on || !c) return
      const f = t.face, b = t.box, q = makeParts(p, m, b, { x: (f.left.x + f.right.x) / 2, y: (f.left.y + f.right.y) / 2 }, f.eye / 2, w), g = c.getContext('2d')!
      const k = Math.min(c.width / (q.cut.width / q.k), c.height / (q.cut.height / q.k)); g.setTransform(k, 0, 0, k, (c.width - (q.cut.width / q.k) * k) / 2, (c.height - (q.cut.height / q.k) * k) / 2)
      if (m) g.drawImage(q.cut, 0, 0, q.cut.width / q.k, q.cut.height / q.k); else g.drawImage(p, b.x0 * p.naturalWidth / w, b.y0 * p.naturalWidth / w, (b.x1 - b.x0) * p.naturalWidth / w, (b.y1 - b.y0) * p.naturalWidth / w, q.pad, q.pad, b.x1 - b.x0, b.y1 - b.y0)
      const at = (v: { x: number; y: number }) => [v.x - b.x0 + q.pad, v.y - b.y0 + q.pad] as const, ball = { x: 0.1, y: 0.18, vx: 0, vy: 0 }
      drawMouth(g, ...at(f.mouth), f.eye / 2, LOOKS.laughing, 0); drawEye(g, ...at(f.left), f.eye / 2, -1, ball, LOOKS.calm, q.skin, 0); drawEye(g, ...at(f.right), f.eye / 2, 1, { ...ball, x: 0.2 }, LOOKS.calm, q.skin, 0)
    })
    return () => { on = false }
  }, [t, photo, w])
  return <canvas ref={ref} width={560} height={440} />
}
