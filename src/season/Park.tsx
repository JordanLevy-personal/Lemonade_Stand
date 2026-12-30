import { useEffect, useRef, useState } from 'react'
import { formatBusinessClock, sceneTimeOfDay } from '../game/daylight'
import { dayProgress } from '../game/season/street'
import { announced } from '../game/season/events'
import type { Call, Street } from '../game/season/street'
import type { Market, Plan, Stand, Visit } from '../game/season/types'
import { StaffedCart } from './StaffedCart'
import { Neighbor } from './Neighbor'
import { Bus, Crowd, Rain, Sky } from './Street'
import { WeatherMark } from './Weather'
import { fruit, money, weather } from './ui'

export function Welcome() {
  return <div className="park welcome">
    <div className="wordmark"><span>Lemonade Stand</span><h1>Market<br/>Week</h1></div>
    <StaffedCart name="You"/>
    <Neighbor index={13}/><Neighbor index={8}/><Neighbor index={10}/>
  </div>
}

export function Park({ market, days, stands, plans, visits, ended, street, now, rain, call, asked, openMenu, description }: {
  market: Market; days: number; stands: Stand[]; plans: Plan[]; visits?: Visit[]; ended: boolean
  street?: Street; now: number; asked: (seat: number, index: number) => number; openMenu: () => void; description: string
  // How far a sudden shower has set in, and what somebody just called out.
  rain: number; call?: Call
}) {
  const me = stands[0]
  const park = useRef<HTMLDivElement>(null)
  const [size,setSize] = useState({ width:800, height:320 })
  useEffect(() => {
    if (!window.ResizeObserver) return
    const observer = new ResizeObserver(([{contentRect:{width,height}}]) => {
      if (width && height) setSize({width,height})
    })
    observer.observe(park.current!)
    return () => observer.disconnect()
  },[])
  // The same stations and handoff times work for two staggered rows.
  // A rotation changes only the scenery and the depth of each walk.
  const terraces = !!street && stands.length > 2 && size.height >= 330 && size.width < size.height * 1.6
  // Price signs fill the sky of a wide scene, and you need to read them to
  // answer a callout. There it reads over the pavement.
  const low = !terraces && size.width > size.height
  const aspect = Math.sqrt(size.width / size.height / 2.5 / (terraces ? 0.58 : 1))
  const scale = Math.min(1.45,Math.max(0.78,Math.min(560/size.width, (terraces ? 1.34 : 2.4)*size.height/size.width)))
  const progress = ended ? 1 : street ? dayProgress(street,now) : 0
  const clock = formatBusinessClock(progress)
  const sky = rain ? 'raining' : market.weather
  // Most markets once had an exact count. With events it is only the usual one.
  const count = announced(market.event) ? 'usually ' + market.visitors : market.visitors + ' visitors'
  return <>
    <div className="forecast">
      <button className="market-menu" aria-label="Market Week menu" title={'Market Week · ' + description} onClick={openMenu}>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M2 4h16M2 10h16M2 16h16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/></svg>
      </button>
      <div><b>Day {market.day} of {days}</b><span className="actual-weather"><WeatherMark kind={sky}/>{rain ? 'Shower' : weather[sky]}{!street && !ended && ' · ' + count}</span></div>
      <span className="market-id">{description}</span>
      <strong className="clock" aria-label={'Market time ' + clock}>{clock}</strong>
      <div><b>{money(me.cash)}</b>Rep {me.reputation.toFixed(0)} / 100</div>
    </div>
    <div ref={park} className={'park ' + sky + (terraces ? ' terraces' : '')} data-time-of-day={sceneTimeOfDay(progress)}>
    <Sky progress={progress} weather={market.weather} rain={rain} event={market.event} stands={stands.length} aspect={aspect} terraces={terraces}/>
    {street?.turn?.kind === 'bus' && <Bus age={now-street.turn.time} scale={scale * (terraces ? 1.1 : 1.5)}/>}
    <div className={'street stalls-' + stands.length}>
      {stands.map((stand,i) => {
        const plan = plans[i]
        const sales = visits?.filter(v => v.winner === i) ?? []
        const drinks = plan && [{ flavor:plan.flavor, cups:plan.cups-(plan.second?.cups ?? 0) }, ...(plan.second ? [plan.second] : [])]
        const serving = street?.walks.find(w => w.seat === i && w.drink && now >= w.handoff-0.34 && now <= w.handoff+0.38)
        const names = drinks?.map(d => fruit[d.flavor]).join(' + ')
        const soldOut = !!plan?.cups && sales.length === plan.cups
        const status = !plan ? '' : !plan.cups ? 'Closed' : street && soldOut ? 'Sold out' : money(plan.price)
        return <div className="stall" key={stand.name}>
          <StaffedCart name={stand.name} seller={stand.seller} seat={i} serving={!!serving} drinks={drinks?.map(d =>
            sales.filter(v => (v.served ?? plan.flavor) === d.flavor).length >= d.cups ? 'empty' : d.flavor)}/>
          <span className={soldOut ? 'chalk sold-out' : 'chalk'}>
            <b>{stand.name}{status && ' · ' + status}</b>
            <span>{plan ? plan.cups ? soldOut && !street ? 'Sold out' : names : null : money(stand.cash)}</span>
          </span>
          {serving && now >= serving.handoff && <strong key={serving.id} className="sale">+{money(asked(i,street!.walks.indexOf(serving)))}</strong>}
        </div>
      })}
    </div>
    {sky === 'raining' && <Rain opacity={rain || 1}/>}
    {call && <p className={'callout ' + call.kind + (low ? ' low' : '')} role="status">{call.words}</p>}
    {street ? <>
      {terraces && <Crowd street={street} now={now} scale={scale} row="back"/>}
      <Crowd street={street} now={now} scale={scale} row={terraces ? 'front' : 'all'}/>
    </> : <><Neighbor index={market.day+7}/><Neighbor index={market.day+12}/></>}
    </div>
  </>
}
