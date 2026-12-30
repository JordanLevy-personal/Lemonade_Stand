import { prop, props } from './props.mjs'
import type { Prop } from './props.mjs'
import type { EventKind } from '../game/season/types'
import { WeatherMark } from './Weather'

const pictures = Object.fromEntries((Object.keys(props) as Prop[]).map(name =>
  [name, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(prop(name))])) as Record<Prop, string>

// A piece of event scenery, inside another drawing.
export function Picture({ name, x, y }: { name:Prop; x:number; y:number }) {
  const [width,height] = props[name]
  return <image href={pictures[name]} x={x} y={y} width={width} height={height}/>
}

// The same drawing, small enough to sit beside the news.
export function EventMark({ event }: { event:EventKind }) {
  if (event === 'shower') return <WeatherMark kind="raining"/>
  const [width,height] = props[event]
  return <svg className="event-mark" aria-hidden="true" viewBox={'0 0 ' + width + ' ' + height}><Picture name={event} x={0} y={0}/></svg>
}
