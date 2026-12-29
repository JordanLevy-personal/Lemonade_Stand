import sharp from 'sharp'
import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { buildAssets } from '../mac/assets.mjs'

const res = 'output/iphone/Resources'
const icon = await buildAssets(res)
const catalog = res + '/Assets.xcassets'
const dir = catalog + '/AppIcon.appiconset'
await mkdir(dir, { recursive: true })
// Fill the square. iOS applies its own corner mask to the installed icon.
await sharp(icon).extract({ left: 60, top: 60, width: 904, height: 904 })
  .resize(1024, 1024).flatten({ background: '#74d6ff' }).png().toFile(dir + '/stand.png')
const info = { author: 'xcode', version: 1 }
await writeFile(catalog + '/Contents.json', JSON.stringify({ info }))
await writeFile(dir + '/Contents.json', JSON.stringify({
  info, images: [{ filename: 'stand.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }],
}))
execFileSync('xcodegen', ['generate', '--spec', 'ios/project.yml'], { stdio: 'inherit' })
