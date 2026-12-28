import '@fontsource/modak/latin-400.css'
import '@fontsource/modak/latin-ext-400.css'
import '@fontsource/modak/devanagari-400.css'
import '@fontsource/kalam/latin-400.css'
import '@fontsource/kalam/latin-700.css'
import '@fontsource/kalam/latin-ext-700.css'
import '@fontsource/kalam/devanagari-400.css'
import '@fontsource/kalam/devanagari-700.css'
import './style.css'
import { ConvexProvider, ConvexReactClient } from 'convex/react'
import { createRoot } from 'react-dom/client'
import { App } from './App'

const client = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string)
createRoot(document.getElementById('root')!).render(<ConvexProvider client={client}><App /></ConvexProvider>)
