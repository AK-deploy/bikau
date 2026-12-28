import { useEffect, useState } from 'react'
import { Front } from './Front'
import { Stall } from './Stall'
import { Tags } from './Tags'

let tell: (() => void) | null = null
export function go(path: string, replace = false) { history[replace ? 'replaceState' : 'pushState']({}, '', path); tell?.() }

export function App() {
  const [path, setPath] = useState(location.pathname)
  useEffect(() => { tell = () => setPath(location.pathname); addEventListener('popstate', tell); return () => { if (tell) removeEventListener('popstate', tell) } }, [])
  const [slug, page] = path.split('/').filter(Boolean)
  if (!slug) return <Front />
  if (page === 'tags') return <Tags slug={slug} />
  return <Stall key={slug} slug={slug} />
}
