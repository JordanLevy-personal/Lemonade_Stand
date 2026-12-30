import { build } from 'vite'
import sharp from 'sharp'
import { seller, owners } from '../src/season/cast.mjs'
import { pitcher } from '../src/season/drinks.mjs'
import { hat, looks } from '../src/season/wardrobe.mjs'
import { flags, prop, props } from '../src/season/props.mjs'
import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises'

// Both native targets bundle exactly the same rules, scenes and audio.
export async function buildAssets(res) {
  await mkdir(res, { recursive: true })
  const [output] = await build({configFile:false,build:{
    write:false, target:'safari17', lib:{entry:'mac/bridge.ts',formats:['iife'],name:'MarketEngine'}
  }})
  await writeFile(res+'/engine.js',output.output.find(a=>a.type==='chunk').code)

  await sharp('src/season/park.svg',{density:288}).png().toFile(res+'/park.png')
  for (const flavor of ['classic','mint','strawberry','empty']) {
    await sharp(Buffer.from(pitcher(flavor))).png().toFile(res+'/pitcher-'+flavor+'.png')
  }
  for(const [i,hue] of [0,298,105,178].entries()){
    await sharp('src/assets/stand.png').modulate({hue}).png().toFile(res+'/cart'+i+'.png')
  }
  for (const [id, name] of owners.entries()) {
    for (const serving of [false,true]) {
      const suffix = serving ? '-serve' : ''
      await sharp(Buffer.from(seller(id, serving))).png().toFile(res+'/owner-'+name+suffix+'.png')
    }
  }
  const outfits = looks.slice(2).map(([skin,hair,top,bottom,trim,size,shorts],i) => ({
    colors:[skin,hair,top,bottom,trim].map(color => parseInt(color,16)), size, shorts, kind:i+8,
  }))
  for (const {kind} of outfits) {
    await sharp(Buffer.from(hat(kind))).png().toFile(res+'/hat'+kind+'.png')
  }
  await writeFile(res+'/wardrobe.json', JSON.stringify(outfits))
  for (const name of Object.keys(props)) {
    await sharp(Buffer.from(prop(name))).png().toFile(res+'/prop-'+name+'.png')
  }
  await writeFile(res+'/flags.json', JSON.stringify(Object.fromEntries(Object.entries(flags).map(([event, colors]) =>
    [event, colors.map(color => parseInt(color.slice(1),16))]))))
  for(const dir of ['Effects','Music']) {
    for(const f of await readdir('mac/'+dir)){
      if (/\.(wav|m4a)$/.test(f)) await copyFile('mac/'+dir+'/'+f,res+'/'+f)
    }
  }
  // Preserve the two shipped native masters. The other four scores use the
  // same gapless MP3 exports as the browser, with one copy in the bundle.
  const native = await readdir('mac/Music')
  await copyFile('src/season/music/mix.json',res+'/mix.json')
  for (const file of await readdir('src/season/music')) {
    if (file.endsWith('.mp3') && !native.includes(file.replace('.mp3','.m4a'))) {
      await copyFile('src/season/music/'+file,res+'/'+file)
    }
  }
  const frame = Buffer.from('<svg width="1024" height="1024" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#74d6ff"/><stop offset="1" stop-color="#e3fbd3"/></linearGradient><clipPath id="mask"><rect x="60" y="60" width="904" height="904" rx="208"/></clipPath></defs><g clip-path="url(#mask)"><rect width="1024" height="1024" fill="url(#sky)"/><circle cx="324" cy="330" r="194" fill="#fff7ac"/><path d="M0 638Q412 453 1024 615V1024H0Z" fill="#70c165"/><path d="M0 742Q734 622 1024 723V1024H0Z" fill="#16716a"/><ellipse cx="509" cy="868" rx="318" ry="44" fill="#174e48"/></g></svg>')
  const art = await sharp('src/assets/stand.png').resize(632,748,{fit:'inside'}).toBuffer()
  const icon = await sharp(frame).composite([{input:art,left:192,top:139}]).png().toBuffer()
  return icon
}
