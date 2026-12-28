const MAX = 1568
/** Shrinks a photo on this device (which also drops its GPS tag) and hands back what will be sent. */
export async function shrink(file: Blob): Promise<{ blob: Blob; w: number; h: number }> {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, MAX / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k)
  if (w < 200 || h < 200) throw new Error('small')
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h)
  const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', 0.86)); if (!blob) throw new Error('blob')
  return { blob, w, h }
}
export async function send(url: string, blob: Blob): Promise<string> {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob }); if (!r.ok) throw new Error('upload'); return (await r.json()).storageId
}
