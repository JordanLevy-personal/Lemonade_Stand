import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

const root = createRoot(document.getElementById('root')!)

// Separate import sites keep Vite's production CSS preloads paired with
// their entry. A shared ternary can collapse them to the Classic stylesheet.
if (new URLSearchParams(location.search).get('play') === 'market') {
  const viewport = document.querySelector<HTMLMetaElement>('meta[name=viewport]')
  if (viewport && !viewport.content.includes('viewport-fit')) viewport.content += ', viewport-fit=cover'
  void import('./season/Season').then(({ default: Season }) => {
    root.render(<StrictMode><Season /></StrictMode>)
  })
} else {
  void import('./App').then(({ default: App }) => {
    root.render(<StrictMode><App /></StrictMode>)
  })
}
