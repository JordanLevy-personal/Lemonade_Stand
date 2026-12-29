import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

const entry = new URLSearchParams(location.search).get('play') === 'market'
  ? import('./season/Season')
  : import('./App')

const root = createRoot(document.getElementById('root')!)
void entry.then(({ default: Game }) => {
  root.render(<StrictMode><Game /></StrictMode>)
})
