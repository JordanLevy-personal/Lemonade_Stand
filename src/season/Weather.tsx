import { weather } from './ui'
import type { Weather } from '../game/types'
import type { Forecast } from '../game/season/types'
import { spoilage } from '../game/season/storage'

export function WeatherMark({ kind }: {kind:Weather}) {
  const sun = kind === 'hot' || kind === 'sunny'
  return <svg className="weather-mark" aria-hidden="true" viewBox="0 0 40 40">
    {sun ? <g stroke={kind === 'hot' ? '#b83c1d' : '#ae6814'} strokeWidth="2.6" strokeLinecap="round">
      {Array.from({length:8},(_,i) => <path key={i} transform={'rotate(' + 45*i + ' 20 20)'} d="M20 3v4"/>)}
      <circle fill={kind === 'hot' ? '#ff8838' : '#ffdf4c'} cx="20" cy="20" r="10"/>
      {kind === 'hot' && <path d="M29 18v12a5 5 0 1 0 7 0V18a3.5 3.5 0 0 0-7 0Z" fill="#ffe1bf"/>}
    </g> : <>
      {kind === 'raining' && <path stroke="#2864a3" d="m11 28-3 7m12-7-3 7m12-7-3 7" strokeWidth="3.5" strokeLinecap="round"/>}
      <path d="M9 25a7 7 0 1 1 1-14 11 11 0 0 1 21 2 6 6 0 1 1 0 12Z"
        fill={kind === 'raining' ? '#87a4bf' : '#e0f0ff'} stroke="#425779" strokeWidth="2.5"/>
    </>}
  </svg>
}

// With events about, nobody can promise how many people will come.
export function Outlook({ forecast, usual }: {forecast:Forecast; usual?:boolean}) {
  const { likely,odds,visitors } = forecast
  return <details className="outlook">
    <summary><WeatherMark kind={likely}/>Tomorrow · {odds[likely]}% {weather[likely].toLowerCase()}</summary>
    <p>{usual && 'Usually '}{visitors} visitors if {weather[likely].toLowerCase()}. Heat spoils more lemons overnight.</p>
    <ul>{(Object.keys(odds) as Weather[]).sort((a,b) => odds[b]-odds[a]).map(w =>
      <li key={w}><WeatherMark kind={w}/>{weather[w]} <b>{odds[w]}%</b><span>{spoilage[w]}% lemon loss</span></li>)}</ul>
  </details>
}
