import { useState } from 'react'
import { noonView } from '../game/season/insights'
import type { Day } from '../game/season/season'
import type { Flavor, NoonCall } from '../game/season/types'
import { Stepper } from './Counter'
import { Pricing } from './Pricing'
import { fruit, money } from './ui'

// The one time a day you can make more. Nothing here hints at what anybody
// would have paid.
export function Noon({ half, charge, answer }: { half: Day; charge?: (price: number) => void; answer: (call: NoonCall) => void }) {
  const { news, passed, more } = noonView(half)
  const [flavor, setFlavor] = useState<Flavor>(more[0].flavor)
  const [cups, setCups] = useState(0)
  const { costs, left } = more.find(m => m.flavor === flavor)!
  const batch = Math.min(cups, costs.length)
  const broke = more.every(m => !m.costs.length)
  return <>
    <div className="ticket service noon" role="region" aria-label="Noon call">
      <div>
        {news && <p className="rival-news">{news}</p>}
        <div className="passed"><b>This morning</b>{passed.map(line => <p key={line}>{line}</p>)}</div>
      </div>
      <div>
        {charge && <Pricing day={half} charge={charge} disabled={!batch && more.every(m => !m.left)}/>}
        <div className="pricing">
          <div className="line"><b>Make more</b>
            <Stepper label="Extra cups" value={batch} disabled={broke} edit={n => setCups(Math.min(costs.length, n))}/></div>
          {more.length > 1 && <div className="segments">{more.map(m => <button key={m.flavor} aria-pressed={m.flavor === flavor}
            disabled={!m.costs.length} onClick={() => setFlavor(m.flavor)}>{fruit[m.flavor]}</button>)}</div>}
          <p>{broke ? 'You don’t have the cash to make more.' :
            (left ? left + (left === 1 ? ' cup' : ' cups') + ' left. ' : 'Sold out. ') + 'Supplies cost 25% extra now.'}</p>
        </div>
      </div>
    </div>
    <div className="rail">
      <button className="gold" onClick={() => answer(batch ? { kind:'more', flavor, cups:batch } : { kind:'hold' })}>
        {batch ? 'Make ' + batch + ' for ' + money(costs[batch - 1]) : 'Carry on'}</button>
    </div>
  </>
}
