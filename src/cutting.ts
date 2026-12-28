import type { ToCut } from './cutter.worker'

/** Cuts things out of the photo in the background. It looks at the photo while Claude does, so each thing can peel off as it wakes. */
export class Cutter {
  private w = new Worker(new URL('./cutter.worker.ts', import.meta.url), { type: 'module' })
  private sent = new Set<string>()
  private over = false
  constructor(photo: Blob, each: (id: string, png: Blob | null) => void, done: (ok: boolean) => void) {
    const end = (ok: boolean) => { if (this.over) return; this.over = true; clearTimeout(slow); this.w.terminate(); done(ok) }, slow = setTimeout(() => end(false), 120_000)
    this.w.onmessage = e => {
      const d = e.data
      if (d.ms) console.debug('cutter', d.lap ?? 'done', d.ms)
      if (d.done) end(true); else if (d.error) { console.warn('no cut-outs on this device:', d.error); end(false) } else if (d.id) each(d.id, d.png)
    }
    this.w.onerror = () => end(false)
    this.w.postMessage({ photo })
  }
  add(t: ToCut) { if (!this.over && !this.sent.has(t.id)) { this.sent.add(t.id); this.w.postMessage({ thing: t }) } }
  last() { if (!this.over) this.w.postMessage({ last: true }) }
  stop() { this.over = true; this.w.terminate() }
}
