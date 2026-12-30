import { useId } from 'react'
import type { Weather } from '../game/types'
import type { Street } from '../game/season/street'
import { lightFrames } from '../game/season/street'
import type { EventKind } from '../game/season/types'
import { juiceColor } from './drinks.mjs'
import { Neighbor } from './Neighbor'
import { Picture } from './Scenery'
import { flags } from './props.mjs'
import scene from './park.svg'

function blend(a: number, b: number, t: number) {
  return a + (b-a)*t
}
function mix(a: number, b: number, t: number) {
  return [16,8,0].reduce((color,shift) => color | Math.round(blend(a>>shift & 255,b>>shift & 255,t)) << shift, 0)
}
const tint = (color: number) => '#' + color.toString(16).padStart(6,'0')
function lightAt(weather: Weather, progress: number) {
  const frames = lightFrames(weather)
  const i = frames.findIndex(f => f.at >= progress)
  const a = frames[Math.max(0,i-1)], b = frames[i]
  const t = a === b ? 0 : (progress - a.at) / (b.at - a.at)
  return { top:mix(a.top,b.top,t), base:mix(a.base,b.base,t), shade:blend(a.shade,b.shade,t), stars:blend(a.stars,b.stars,t) }
}

// A sudden shower turns the day's own light into a rainy one as it sets in.
export function Sky({ progress, weather, rain, event, stands, aspect, terraces }: {
  progress:number; weather:Weather; rain:number; event?:EventKind; stands:number; aspect:number; terraces:boolean
}) {
  const gradient = useId()
  const day = lightAt(weather,progress), storm = lightAt('raining',progress)
  const { shade, stars } = day
  const sunny = weather !== 'cloudy' && weather !== 'raining'
  const hot = weather === 'hot'
  const clouds = weather === 'raining' ? [['#60769c',0.97]] as const : [['#cad9e6',weather === 'cloudy' ? 0.85*(1-rain) : 0],['#60769c',0.97*rain]] as const
  // Keep the illustrated trees and shoreline close to their natural aspect
  // on tall phones. Extend the sky above and the paving below that strip.
  const landscape = Math.min(1,1.12*aspect*aspect)
  const horizon = 264 - (terraces ? 0 : 23*(1-landscape))
  const x = 170 + progress * 460
  const y = 92 - 48 * Math.sin(progress * Math.PI) + Math.max(0,progress-0.75)*350
  const circle = (x:number,y:number) => 'translate(' + x + ' ' + y + ') scale(' + 1/aspect + ' ' + aspect + ')'
  return <svg className="market-sky" aria-hidden="true" viewBox="0 0 800 320" preserveAspectRatio="none">
    {terraces && <>
      <rect width="800" height="320" fill="#f2cc93"/>
      <path d="M0 192h800M0 222h800M0 252h800M0 282h800M0 312h800M154 192v30m288 0v30m182 0v30m-466 0v30M320 192v30m-252 0v30m301 0v30m244 0v30"
        fill="none" stroke="#dfa96b" strokeWidth="1.7"/>
      <rect width="800" height="320" fill="#241e52" opacity={shade}/>
    </>}
    <g transform={terraces ? 'scale(1 .58)' : undefined}>
    <defs><linearGradient id={gradient} x2="0" y2="1">
      <stop stopColor={tint(mix(day.top,storm.top,rain))}/><stop offset="1" stopColor={tint(mix(day.base,storm.base,rain))}/>
    </linearGradient></defs>
    <rect width="800" height="320" fill={'url(#' + gradient + ')'}/>
    <rect width="800" y={horizon} height={320-horizon} fill="#f2cc93"/>
    <path d="M0 289h800M0 311h800M290 289v22m225 0v9" stroke="#dda976" strokeWidth="1.7" fill="none"/>
    <g opacity={(sunny ? blend(1,0.08,rain) : 0.08)*(1-stars)} transform={circle(x,y)}>
      {hot && <g stroke="#ffbe56" strokeWidth="6" strokeLinecap="round">
        {Array.from({length:12},(_,i) => <path key={i} d="M0-47v-14"
          transform={'rotate(' + i*30 + ')'}/>)}
      </g>}
      <circle r="55" fill="#fff6c4" opacity=".23"/>
      <circle r="40" fill="#fff8c7" opacity=".42"/>
      <circle r={hot ? 37 : 30} fill={hot ? '#ff902a' : '#ffe16c'}/>
      <circle r="24" fill="#fff399"/>
    </g>
    <g opacity={stars} fill="#fffae2">
      {Array.from({length:32},(_,n) => <circle key={n} cx={17+n*293%768} cy={9+n*71%131} r={n%4 ? 1.6 : 2.6}/>)}
      <path transform={circle(stands%2 ? 295 : 400,34)} d="M2-21a22 22 0 1 0 18 32A23 23 0 0 1 2-21Z"/>
    </g>
    {sunny && landscape < 0.72 && <g fill="white" opacity={0.8*(1-stars)}>
      <path transform={'translate(45 67) scale(1 ' + landscape + ')'}
        d="M0 0a28 28 0 0 1 40-22 45 45 0 0 1 81 7 24 24 0 0 1 35 15Z"/>
      <path transform={'translate(557 88) scale(1 ' + landscape + ')'}
        d="M0 0q12-27 45-20 26-62 98-10 21 0 28 22l32 8Z"/>
    </g>}
    <image width="800" height="320" href={scene}
      transform={'translate(0 ' + (horizon-264*landscape) + ') scale(1 ' + landscape + ')'}/>
    {event && <Scenery event={event} transform={circle(800*(terraces ? stands === 4 ? 0.61 : 0.25 : [0,0.24,0.5,0.36,0.5][stands]),horizon-3)}/>}
    {clouds.map(([color,opacity]) => !!opacity && <g key={color} opacity={opacity}>
      {Array.from({length:7},(_,i) => <g key={i} transform={'translate(' + (i*118-40) + ' ' + (i%2 ? 37 : 62) + ') scale(1 ' + Math.max(0.65,landscape) + ')'}>
        <path d="M13 0a24 24 0 0 1 9-47 35 35 0 0 1 65-5 24 24 0 0 1 39 10 22 22 0 1 1 7 42Z"
          fill={color}/>
        <path d="M18-5Q42-32 62-13Q85-39 123-5Z" fill="#526183" opacity=".26"/>
      </g>)}
    </g>)}
    {hot && rain < 1 && <g opacity={1-rain} stroke="#fff6b9" fill="none" strokeWidth="4" strokeLinecap="round">
      <rect width="800" height="320" fill="#ffb325" opacity={0.18*(1-stars)} stroke="none"/>
      {[102,350,640].map(v => <g key={v} transform={'translate(' + v + ' ' + (110+62*landscape) + ') scale(1 ' + landscape + ')'}>
        <path className="heat-lines" d="M0 0c-19-16 13-23-2-40m19 40c-19-22 14-33 0-55m18 55c-19-16 13-23-2-40"/>
      </g>)}
    </g>}
    <rect width="800" height="320" fill="#241e52" opacity={shade}/>
    {event && flags[event] && <g data-flags>
      <path fill="none" stroke="#3d2e4b" strokeWidth="2" d="M0 62Q200 126 400 62Q600 126 800 62"/>
      {Array.from({length:20},(_,n) => {
        const x = n*40+6, u = (x%400)/400, colors = flags[event]!
        return <path key={n} transform={circle(x,62+128*u*(1-u))} fill={colors[n%colors.length]} stroke="#3d2e4b" strokeOpacity=".35" d="M-10 0H10L0 21Z"/>
      })}
    </g>}
    <g opacity={Math.min(1,stars*2)}>
      <path fill="none" stroke="#3d2e4b" strokeWidth="2" d="M0 62Q200 126 400 62Q600 126 800 62"/>
      {Array.from({length:20},(_,n) => {
        const x = n*40+20, u = (x%400)/400
        return <g key={n} transform={'translate(' + x + ' ' + (67+128*u*(1-u)) + ')'}>
          <circle r="12" fill="#ffb657" opacity=".24"/><circle r="4.5" fill="#ffe687"/><circle r="2.5" fill="#fffddd"/>
        </g>
      })}
    </g>
    </g>
  </svg>
}

// What the event brought to the park. The wheel is drawn apart from its legs
// so it can turn.
function Scenery({ event, transform }: { event:EventKind; transform:string }) {
  if (event === 'bus' || event === 'shower') return null
  return <g transform={transform} data-scenery={event}>
    {event === 'fair' ? <g transform="scale(.86)">
      <Picture name="legs" x={-90} y={-220}/>
      <g className="big-wheel"><Picture name="wheel" x={-90} y={-220}/></g>
    </g> : event === 'carnival' ? <Picture name="carnival" x={-115} y={-176}/> : event === 'run' ? <Picture name="run" x={-125} y={-150}/> :
      <Picture name="works" x={-135} y={-150}/>}
  </g>
}

// The tour bus pulls in behind the carts, lets everybody off and drives on.
export function Bus({ age, scale }: { age:number; scale:number }) {
  if (age < 0 || age > 9) return null
  const arriving = 1 - Math.pow(1 - Math.min(1,age/1.3),3), leaving = Math.max(0,(age-6.5)/2.5)
  const x = 400 - 720*(1-arriving) + 760*leaving*leaving
  const at = (x: number) => 'translate(' + x + ' 268) scale(' + scale + ')'
  return <svg className="market-crowd road" aria-hidden="true" viewBox="0 0 800 320" preserveAspectRatio="none">
    <g className="walking" transform={at(x)}><Picture name="bus" x={-150} y={-142}/></g>
    <g className="still" transform={at(400)}><Picture name="bus" x={-150} y={-142}/></g>
  </svg>
}

// Two depths of staggered drops. Each layer advances one tile per cycle,
// so neither the seam nor a horizontal row of drops catches the eye.
export function Rain({ opacity }: { opacity:number }) {
  const tile = useId()
  return <svg className="rainfall" opacity={opacity} aria-hidden="true" viewBox="0 0 800 320" preserveAspectRatio="none">
    <defs><pattern id={tile} width="271" height="160" patternUnits="userSpaceOnUse">
      {Array.from({length:29},(_,i) => <path key={i} stroke="#e7faff" strokeWidth={1.1+i%3*0.5}
        strokeLinecap="round" opacity={0.36+(i*13%39)/100}
        d={'M' + (4+(i*117)%262) + ' ' + (3+(i*i*23+i*5)%141) + 'v' + (6+i*7%10)}/>)}
    </pattern></defs>
    <g transform="skewX(-13)">
      <rect width="980" height="530" y="-170" className="near-drops" fill={'url(#'+tile+')'}/>
      <g transform="translate(-70 17) scale(.76)">
        <rect width="1350" height="685" y="-207" opacity=".64" className="far-drops" fill={'url(#'+tile+')'}/>
      </g>
    </g>
  </svg>
}

function Walker({ walk, now, scale:adult }: { walk: Street['walks'][number]; now: number; scale:number }) {
  const { handoff,direction,speed,target,drink,pause,lane,id,flyer,wear } = walk
  const scale = adult * (wear === 'kid' ? 0.76 : 1)
  const age = now - handoff
  const distance = Math.min(age,0) + Math.max(age-pause,0)
  const x = target + direction*distance*speed
  const stopped = age >= 0 && age <= pause
  const lift = stopped ? 0 : 2.3 * Math.abs(Math.sin(now*9))
  const height = 98 + lane*20
  const y = 288 + lane*28 - height*scale - lift
  const sip = Math.max(0,Math.min(1,age/0.32,(1.04-age)/0.34))
  return <g transform={'translate(' + x*800 + ' ' + y + ') scale(' + (direction*scale) + ' ' + scale + ')'}>
    <svg x="-36" width="72" height={height} viewBox="0 0 72 128">
      <Neighbor index={id}/>
      {wear === 'bib' && <g data-bib transform="translate(37 65) rotate(4)">
        <rect x="-9" y="-8" width="18" height="15" rx="2" fill="#fffdf3" stroke="#452d38" strokeWidth="1.6"/>
        <path d="M-5-3h3v6m4-6h4l-3 6" transform={direction < 0 ? 'scale(-1 1)' : undefined} fill="none" stroke="#e5452f" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
      </g>}
      {flyer && age < 0 && <g data-flyer transform="translate(56 62) rotate(9)" stroke="#452d38" strokeWidth="2" strokeLinejoin="round">
        <path d="M-9-13H9V12H-9Z" fill="#ffdf4c"/><path d="M-5-6H5M-5 0H5M-5 6H1" fill="none" strokeWidth="1.8"/>
      </g>}
      {drink && age >= 0 && <g data-cup={drink} transform={'translate(57 ' + (66-13*sip) + ') rotate(' + (-sip*12) + ')'}
        stroke="#452d38" strokeWidth="2" strokeLinejoin="round">
        <path d="M-8-17h6l5 11" fill="none" strokeWidth="5"/>
        <path d="M-8-17h6l5 11" fill="none" stroke="white"/>
        <path fill={juiceColor(drink)} d="M-8-9H9L6 10H-5Z"/>
        <path stroke="#fffaf2" strokeWidth="3" d="M-8-8H9M4-5l-1 8"/>
      </g>}
    </svg>
  </g>
}

export function Crowd({ street, now, row, scale }: { street:Street; now:number; row:'front'|'back'|'all'; scale:number }) {
  const walks = row === 'all' ? street.walks : street.walks.filter(w => w.seat % 2 === (row === 'back' ? 1 : 0))
  const visible = walks.filter(w => w.start <= now && w.end > now).sort((a,b)=>a.lane-b.lane)
  const current = walks.findLast(w => now >= w.handoff && now < w.handoff+w.pause+1)
  const comment = current && now-current.handoff > (current.drink ? 0.65 : 0.04)
  return <svg className={'market-crowd ' + row} aria-hidden="true" viewBox="0 0 800 320" preserveAspectRatio="none">
    <g className="walking">{visible.map(w => <Walker key={w.id} walk={w} now={now} scale={scale}/>)}</g>
    {current && <g className="still"><Walker walk={current} now={current.handoff+0.8} scale={scale}/></g>}
    {comment && <g transform={'translate(' + Math.max(87*scale,Math.min(800-87*scale,current.target*800)) + ' ' +
      (293 - 144*scale) + ') scale(' + scale + ')'}>
      <path d="M-63-23h126a18 18 0 0 1 0 36H8l-8 11-8-11h-55a18 18 0 0 1 0-36Z" stroke="#173e3b" strokeWidth="2" fill="#fffcef"/>
      <text y="1" textAnchor="middle" fill="#153e32" fontSize="19" fontWeight="800">{current.words}</text>
    </g>}
  </svg>
}
