import sharp from 'sharp'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { buildAssets } from '../mac/assets.mjs'

// The same engine, art and sound as the iPhone app, plus Android's icon.
const out = 'output/android'
await rm(out, { recursive: true, force: true })
const icon = await buildAssets(out + '/assets')
const art = await sharp(icon).extract({ left: 60, top: 60, width: 904, height: 904 }).toBuffer()
for (const [name, scale] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
  const dir = `${out}/res/mipmap-${name}`
  await mkdir(dir, { recursive: true })
  await sharp(art).resize(48 * scale, 48 * scale).png().toFile(dir + '/icon.png')
  // Launchers crop an adaptive icon to its middle two thirds.
  await sharp(art).resize(108 * scale, 108 * scale).png().toFile(dir + '/icon_art.png')
}
await mkdir(out + '/res/mipmap-anydpi', { recursive: true })
await writeFile(out + '/res/mipmap-anydpi/icon.xml', `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/sky" />
    <foreground android:drawable="@mipmap/icon_art" />
</adaptive-icon>
`)
