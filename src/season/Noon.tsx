import { useEffect, useRef, useState } from 'react'
import { noonView } from '../game/season/insights'
import type { Day } from '../game/season/season'
import type { Flavor, NoonCall } from '../game/season/types'
import { Stepper } from './Counter'
import { fruit, money, weather } from './ui'

const toNickel = (n: number) => Math.round(n * 20) / 20

// One call a day. Holding is always a single tap, and nothing here hints at
// what anybody would have paid.
export function Noon({ half, call }: { half: Day; call: (call: NoonCall) => void }) {
  const view = noonView(half)
  const { ceiling, waiting, more } = view
  const [mode, setMode] = useState<'price' | 'more' | null>(null)
  const [price, setPrice] = useState(view.price)
  const [flavor, setFlavor] = useState<Flavor>(more[0].flavor)
  const [cups, setCups] = useState(1)
  const { costs } = more.find(m => m.flavor === flavor)!
  const batch = Math.min(cups, costs.length)
  const broke = more.every(m => !m.costs.length)
  const panel = useRef<HTMLDivElement>(null)
  // On a short screen the controls open below the fold.
  useEffect(() => { if (mode) panel.current?.scrollIntoView?.({ block:'nearest' }) }, [mode])
  const pick = (next: typeof mode) => setMode(mode === next ? null : next)
  return <>
    <div className="news"><b>Noon · {weather[half.market.weather]}</b><span>Your call for the afternoon</span></div>
    <div className="ticket service noon" role="region" aria-label="Noon call">
      <p className="waiting"><b>{waiting}</b> people still to come</p>
      <table><thead><tr><th>Stand</th><th>Price</th><th>Sold</th><th>Left</th></tr></thead>
        <tbody>{view.stands.map(s => <tr key={s.name}>
          <th scope="row">{s.name}</th>
          <td>{s.cups ? money(s.price) : 'Closed'}</td>
          <td>{s.cups ? s.sold : ''}</td>
          <td><span className="pour-count">{s.drinks.map(d => <span key={d.flavor} className={d.flavor}>
            {d.left ? d.left + ' ' + fruit[d.flavor] : fruit[d.flavor] + ' gone'}</span>)}</span></td>
        </tr>)}</tbody>
      </table>
      {!!view.passed.length && <ul className="passed">{view.passed.map(line => <li key={line}>{line}</li>)}</ul>}
      <div className="calls">
        <button aria-pressed={mode === 'price'} onClick={() => pick('price')}><b>Change price</b>Now {money(view.price)}</button>
        <button aria-pressed={mode === 'more'} disabled={broke} onClick={() => pick('more')}><b>Make more</b>
          {broke ? 'Not enough cash' : 'From ' + money(Math.min(...more.filter(m => m.costs.length).map(m => m.costs[0])))}</button>
      </div>
      {mode === 'price' && <div className="call" ref={panel}>
        <div className="line"><b>Price until 6 PM</b>
          <Stepper label="Afternoon price" step={0.05} value={price} edit={n => setPrice(ceiling === null ? n : Math.min(ceiling, n))}/></div>
        {ceiling !== null && <p>Happy hour already discounted your sugar, so stay at {money(ceiling)} or less.</p>}
      </div>}
      {mode === 'more' && <div className="call" ref={panel}>
        {more.length > 1 && <div className="segments">{more.map(m => <button key={m.flavor} aria-pressed={m.flavor === flavor}
          disabled={!m.costs.length} onClick={() => setFlavor(m.flavor)}>{fruit[m.flavor]}</button>)}</div>}
        <div className="line"><b>Extra cups</b><Stepper label="Extra cups" value={batch} edit={n => setCups(Math.max(1, Math.min(costs.length, n)))}/></div>
        <p>Your pantry goes in first. Anything you buy now costs 25% more than this morning.</p>
      </div>}
    </div>
    <div className="rail">
      <div>Cash<b>{money(view.cash)}</b></div>
      <button className={mode ? undefined : 'gold'} onClick={() => call({ kind:'hold' })}>Hold at {money(view.price)}</button>
      {mode === 'price' && <button className="gold" disabled={price === view.price} onClick={() => call({ kind:'price', price:toNickel(price) })}>
        Charge {money(toNickel(price))}</button>}
      {mode === 'more' && <button className="gold" disabled={!batch} onClick={() => call({ kind:'more', flavor, cups:batch })}>
        Make {batch} · {money(costs[batch - 1] ?? 0)}</button>}
    </div>
  </>
}
