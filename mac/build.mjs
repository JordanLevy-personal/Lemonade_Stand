import { buildAssets } from './assets.mjs'
import sharp from 'sharp'
import { execFileSync } from 'node:child_process'
import { copyFile, mkdir, readdir } from 'node:fs/promises'
import { resolve } from 'node:path'

if (process.platform !== 'darwin') throw Error('Market Week for Mac requires macOS and Swift.')
const testing = process.argv.includes('--verify')
const app = resolve('output', testing ? 'Market Week Tests.app' : 'Market Week.app')
const base = app + '/Contents'
const res = base + '/Resources'
const bin = base + '/MacOS'
const icons = resolve('output/Market.iconset')
for (const dir of [res, bin, icons]) await mkdir(dir, {recursive:true})

const icon = await buildAssets(res)
for(const n of [16,32,128,256,512]) for(const [suffix,s] of [['',1],['@2x',2]]){
  await sharp(icon).resize(n*s).png().toFile(icons+'/icon_'+n+'x'+n+suffix+'.png')
}
function run(cmd,args){ execFileSync(cmd,args,{stdio:'inherit'}) }
run('iconutil',['-c','icns','-o',res+'/Market.icns',icons])
await copyFile('mac/Info.plist',base+'/Info.plist')
if (testing) run('plutil',['-replace','CFBundleIdentifier','-string','games.lemonadestand.marketweek.tests',base+'/Info.plist'])
const sources=(await readdir('mac')).filter(f=>f.endsWith('.swift')).map(f=>'mac/'+f)
const flags = testing ? ['-D','PLAYTEST'] : ['-O','-whole-module-optimization']
run('xcrun',['swiftc','-swift-version','5','-parse-as-library','-target',(process.arch === 'x64' ? 'x86_64' : process.arch)+'-apple-macos14.0',...flags,...sources,'-o',bin+'/MarketWeek'])
run('codesign',['-s','-','--force',app])
run('codesign',['--verify','--strict',app])
console.log(app)
if (testing) run(bin+'/MarketWeek',[resolve('output/verification')])
