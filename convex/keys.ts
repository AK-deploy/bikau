/** Owners have no account: the browser that made a stall keeps its key, and only a hash is stored here. */
export async function hash(key: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('bikau:' + key))
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('')
}

const A = ['loud', 'sleepy', 'brave', 'dusty', 'golden', 'cheeky', 'lucky', 'grumpy', 'shiny', 'wobbly', 'proud', 'spicy', 'noisy', 'velvet', 'rusty', 'royal']
const B = ['kettle', 'radio', 'mango', 'scooter', 'trumpet', 'pigeon', 'samosa', 'lantern', 'camera', 'bangle', 'carrom', 'umbrella', 'pressure', 'chappal', 'tabla', 'biscuit']
export function newSlug(): string {
  const r = crypto.getRandomValues(new Uint32Array(3))
  return `${A[r[0] % A.length]}-${B[r[1] % B.length]}-${100 + (r[2] % 900)}`
}
