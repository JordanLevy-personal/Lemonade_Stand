import { build } from 'vite'
import sharp from 'sharp'
import { execFileSync } from 'node:child_process'
import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

if (process.platform !== 'darwin') throw Error('Market Week for Mac requires macOS and Swift.')
const testing = process.argv.includes('--verify')
const app = resolve('output', testing ? 'Market Week Tests.app' : 'Market Week.app')
const base = app + '/Contents'
const res = base + '/Resources'
const bin = base + '/MacOS'
const icons = resolve('output/Market.iconset')
for (const dir of [res, bin, icons]) await mkdir(dir, {recursive:true})

const [output] = await build({configFile:false,build:{
  write:false, target:'safari17', lib:{entry:'mac/bridge.ts',formats:['iife'],name:'MarketEngine'}
}})
await writeFile(res+'/engine.js',output.output.find(a=>a.type==='chunk').code)

await sharp('src/season/park.svg',{density:288}).png().toFile(res+'/park.png')
for(const [i,hue] of [0,298,105,178].entries()){
  await sharp('src/assets/stand.png').modulate({hue}).png().toFile(res+'/cart'+i+'.png')
}
for(const dir of ['Effects','Music']) {
  for(const f of await readdir('mac/'+dir)){
    if (/\.(wav|m4a)$/.test(f)) await copyFile('mac/'+dir+'/'+f,res+'/'+f)
  }
}
const frame = Buffer.from('<svg width="1024" height="1024" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#74d6ff"/><stop offset="1" stop-color="#e3fbd3"/></linearGradient><clipPath id="mask"><rect x="60" y="60" width="904" height="904" rx="208"/></clipPath></defs><g clip-path="url(#mask)"><rect width="1024" height="1024" fill="url(#sky)"/><circle cx="324" cy="330" r="194" fill="#fff7ac"/><path d="M0 638Q412 453 1024 615V1024H0Z" fill="#70c165"/><path d="M0 742Q734 622 1024 723V1024H0Z" fill="#16716a"/><ellipse cx="509" cy="868" rx="318" ry="44" fill="#174e48"/></g></svg>')
const art = await sharp('src/assets/stand.png').resize(632,748,{fit:'inside'}).toBuffer()
const icon = await sharp(frame).composite([{input:art,left:192,top:139}]).png().toBuffer()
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
