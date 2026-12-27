import { StaffedCart } from './StaffedCart'
import { Neighbor } from './Neighbor'
import { fruit, money, weather } from './ui'
import type { Market, Plan, Stand, Visit } from '../game/season/types'

export function Welcome() {
  return <div className="park welcome">
    <div className="wordmark"><span>Lemonade Stand</span><h1>Market<br/>Week</h1></div>
    <StaffedCart name="You"/>
    <Neighbor index={13}/><Neighbor index={8}/><Neighbor index={10}/>
  </div>
}

export function Park({ market, days, stands, plans, visits, ended }: {
  market: Market; days: number; stands: Stand[]; plans: Plan[]; visits?: Visit[]; ended: boolean
}) {
  const me = stands[0]
  const current = visits?.at(-1)
  const time = ended ? '6 PM' : !visits ? '8 AM' : Math.floor(8 + visits.length / market.visitors * 10)
  const sold = stands.map((_, i) => visits?.filter(v => v.winner === i).length ?? 0)
  return <div className={'park ' + market.weather + (ended ? ' sunset' : '')}>
    <div className="forecast">
      <div><b>Day {market.day} of {days}</b>{weather[market.weather]} · {market.visitors} visitors</div>
      <strong>{typeof time === 'string' ? time : (time % 12 || 12) + (time < 12 ? ' AM' : ' PM')}</strong>
      <div><b>{money(me.cash)}</b>Rep {me.reputation.toFixed(0)} / 100</div>
    </div>
    <div className={'street stalls-' + stands.length}>
      {stands.map((stand, i) => <div className="stall" key={stand.name}>
        <StaffedCart name={stand.name} serving={current?.winner === i && !ended}/>
        <span className="chalk">
          <b>{stand.name}{plans[i]?.cups ? ' · ' + money(plans[i].price) : ''}</b>
          {plans[i] ? !plans[i].cups ? 'Closed' : visits ? sold[i] + ' sold' : fruit[plans[i].flavor] : money(stand.cash)}
        </span>
        {current?.winner === i && !ended && <strong key={current.id} className="sale">+{money(plans[i].price)}</strong>}
      </div>)}
    </div>
    {current && !ended
      ? <span className={'customer ' + (current.winner === null ? 'passing' : 'seat-' + current.winner)} key={current.id}>
          <Neighbor index={Number(current.id.split('-')[1])}/></span>
      : <><Neighbor index={market.day + 7}/><Neighbor index={market.day + 12}/></>}
  </div>
}
