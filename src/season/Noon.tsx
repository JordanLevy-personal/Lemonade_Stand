import { useState } from 'react'
import type { NoonAnswer } from '../game/season/book'
import { noonView } from '../game/season/insights'
import type { Day } from '../game/season/season'
import type { Flavor } from '../game/season/types'
import { Stepper } from './Counter'
import { fruit, money, weather } from './ui'

// The one time a day you can make more. Holding is always a single tap, and
// nothing here hints at what anybody would have paid.
export function Noon({ half, answer }: { half: Day; answer: (answer: NoonAnswer) => void }) {
  const view = noonView(half)
  const { ceiling, waiting, more } = view
  // Markets that began under edition 4 take a new price or extra cups.
  const either = half.results[0].plan.edition === 4
  const [price, setPrice] = useState(view.price)
  const [flavor, setFlavor] = useState<Flavor>(more[0].flavor)
  const [cups, setCups] = useState(0)
  const { costs } = more.find(m => m.flavor === flavor)!
  const batch = Math.min(cups, costs.length)
  const broke = more.every(m => !m.costs.length)
  const changed = price !== view.price
  const plans = [changed ? 'Charge ' + money(price) : '', batch ? 'Make ' + batch + ' for ' + money(costs[batch - 1]) : ''].filter(Boolean)
  return <>
    <div className="news"><b>Noon · {weather[half.market.weather]}</b><span>Your call for the afternoon</span></div>
    <div className="ticket service noon" role="region" aria-label="Noon call">
      <div><p className="waiting"><b>{waiting}</b> people still to come</p>
      {view.news && <p className="rival-news">{view.news}</p>}
      <table><thead><tr><th>Stand</th><th>Price</th><th>Sold</th><th>Left</th></tr></thead>
        <tbody>{view.stands.map(s => <tr key={s.name}>
          <th scope="row">{s.name}</th>
          <td>{s.cups ? money(s.price) : 'Closed'}</td>
          <td>{s.cups ? s.sold : ''}</td>
          <td><span className="pour-count">{s.drinks.map(d => <span key={d.flavor} className={d.flavor}>
            {d.left ? d.left + ' ' + fruit[d.flavor] : fruit[d.flavor] + ' gone'}</span>)}</span></td>
        </tr>)}</tbody>
      </table></div>
      <div>{!!view.passed.length && <ul className="passed">{view.passed.map(line => <li key={line}>{line}</li>)}</ul>}
      <div className="calls"><div className="call">
        <div className="line"><b>Make more</b>
          <Stepper label="Extra cups" value={batch} disabled={broke} edit={n => {
            setCups(Math.min(costs.length, n))
            if (either && n) setPrice(view.price)
          }}/></div>
        {more.length > 1 && <div className="segments">{more.map(m => <button key={m.flavor} aria-pressed={m.flavor === flavor}
          disabled={!m.costs.length} onClick={() => setFlavor(m.flavor)}>{fruit[m.flavor]}</button>)}</div>}
        <p className={broke ? undefined : 'hint'}>{broke ? 'You don’t have the cash to make more.' :
          'Your pantry first. Shopping now costs 25% extra.'}</p>
      </div>
      <div className="call">
        <div className="line"><b>Price</b>
          <Stepper label="Afternoon price" step={0.05} value={price} edit={n => {
            setPrice(ceiling === null ? n : Math.min(ceiling, n))
            if (either) setCups(0)
          }}/></div>
        <p className={ceiling !== null || either ? undefined : 'hint'}>{ceiling !== null ?
          'Happy hour already discounted your sugar, so stay at ' + money(ceiling) + ' or less.' :
          either ? 'Change the price or make more, not both.' : 'You can change it again all afternoon.'}</p>
      </div></div></div>
    </div>
    <div className="rail">
      <div>Cash<b>{money(view.cash)}</b></div>
      <button className={plans.length ? undefined : 'gold'} onClick={() => answer({ price:view.price })}>Hold at {money(view.price)}</button>
      {!!plans.length && <button className="gold" onClick={() => answer({ price, ...(batch ? { more:{ flavor, cups:batch } } : {}) })}>{plans.join(' · ')}</button>}
    </div>
  </>
}
