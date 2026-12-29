// Your own photo, on screen the moment you pick it. It stays above the page while the photo is sent and the stall loads, then fades into the live one.
let up: HTMLElement | null = null, url = '', late = 0

export function peek(photo: Blob) {
  unpeek(true); url = URL.createObjectURL(photo)
  up = document.createElement('div'); up.className = 'peek'
  const img = new Image(), p = document.createElement('p'); img.alt = ''; img.src = url; img.onerror = () => unpeek(true)
  p.className = 'waking'; p.setAttribute('role', 'status'); p.textContent = 'Shh. Waking them up'
  up.append(img, p); document.body.append(up); late = window.setTimeout(() => unpeek(), 45_000)
}
export function unpeek(now = false) {
  const e = up, u = url; if (!e) return
  up = null; clearTimeout(late); e.classList.add('off'); setTimeout(() => { e.remove(); URL.revokeObjectURL(u) }, now ? 0 : 450)
}
