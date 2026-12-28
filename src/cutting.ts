import type { CutJob } from './cutter.worker'

export type { CutJob }
/** Cuts every thing out of the photo in the background. Calls back once for each, in order. */
export function cutOut(job: CutJob, each: (id: string, png: Blob | null) => void): Promise<void> {
  return new Promise((ok, no) => {
    const w = new Worker(new URL('./cutter.worker.ts', import.meta.url), { type: 'module' })
    const stop = setTimeout(() => { w.terminate(); no(new Error('slow')) }, 90_000)
    const end = (f: () => void) => { clearTimeout(stop); w.terminate(); f() }
    w.onmessage = e => { if (e.data.done) end(ok); else if (e.data.error) end(() => no(new Error(e.data.error))); else each(e.data.id, e.data.png) }
    w.onerror = e => end(() => no(new Error(e.message)))
    w.postMessage(job)
  })
}
