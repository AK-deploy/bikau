// There is no sign-up. This browser keeps one key: it proves which stalls are yours and which offers are yours.
const read = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
export const save = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private window: the key lives as long as the tab */ } }
const fresh = () => [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, '0')).join('')
export const KEY = (() => { const k = read('bikau') ?? fresh(); save('bikau', k); return k })()
export const recall = read
