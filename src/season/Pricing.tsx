import type { Day } from '../game/season/season'
import { priceCeiling } from '../game/season/market'
import { postedNow } from '../game/season/book'
import { Stepper } from './Counter'
import { money } from './ui'

// The price on your cart. The day carries on while you change it, and whoever
// gets to your stand next pays what the sign says.
export function Pricing({ day, charge, disabled }: { day: Day; charge: (price: number) => void; disabled: boolean }) {
  const price = postedNow(day)
  const ceiling = priceCeiling(day.results[0])
  return <div className="pricing">
    <div className="line"><b>Your price</b>
      <Stepper label="Your price" step={0.05} value={price} disabled={disabled} late edit={n => {
        const next = Math.min(ceiling ?? n, n)
        if (next !== price) charge(next)
      }}/></div>
    {ceiling !== null && <p>{money(ceiling)} at most with Happy hour</p>}
  </div>
}
