import { mkdir, writeFile } from 'node:fs/promises'
import { build } from 'vite'
import react from '@vitejs/plugin-react'

const [bundle] = await build({
  configFile: false,
  plugins: [react()],
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    lib: { entry: 'src/season/offline.tsx', formats: ['iife'], name: 'MarketWeek' },
    write: false,
  },
})
const code = bundle.output.find(item => item.type === 'chunk').code
const css = bundle.output.find(item => item.fileName.endsWith('.css')).source
const html = '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">' +
  '<title>Market Week · Lemonade Stand</title><style>' + css +
  '</style></head><body><div id="root"></div><script>' +
  code.replaceAll('</script', '<\\/script') + '</script></body></html>'
await mkdir('output', { recursive: true })
await writeFile('output/market-week.html', html)
