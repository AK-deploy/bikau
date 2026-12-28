const LOOK = 1568, FINE = 2800
type Shot = { blob: Blob; w: number; h: number }
/** Shrinks a photo on this device (which also drops its GPS tag): one size for Claude to read, a sharper one for close-ups. */
export async function shrink(file: Blob): Promise<{ look: Shot; fine: Shot | null }> {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' })
  if (Math.min(img.width, img.height) < 200) throw new Error('small')
  const at = async (max: number, q: number): Promise<Shot> => {
    const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height)
    const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', q)); if (!blob) throw new Error('blob')
    return { blob, w: c.width, h: c.height }
  }
  return { look: await at(LOOK, 0.86), fine: Math.max(img.width, img.height) > LOOK * 1.15 ? await at(FINE, 0.82) : null }
}
export async function send(url: string, blob: Blob): Promise<string> {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob }); if (!r.ok) throw new Error('upload'); return (await r.json()).storageId
}
