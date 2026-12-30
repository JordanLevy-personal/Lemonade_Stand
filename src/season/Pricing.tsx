import { Stepper } from './Counter'
import { money } from './ui'

// The price on your cart while the stand is open. The street waits while you
// choose, and only people who haven't come into view will see the new one.
export function Pricing({ price, edit, left, coming, bus, ceiling }: {
  price: number; edit: (price: number) => void; left: number; coming: number; ceiling: number | null
  // Everybody heard at noon that one is due.
  bus?: boolean
}) {
  return <div className="pricing">
    <div className="line"><b>Your price</b>
      <Stepper label="Your price" step={0.05} value={price} disabled={!left || !coming}
        edit={n => edit(ceiling === null ? n : Math.min(ceiling, n))}/></div>
    <p>{left ? left + (left === 1 ? ' cup' : ' cups') + ' left' : 'Sold out'} · {coming === 1 ? '1 person' : coming + ' people'} to come{bus && ', and a tour bus'}
      {ceiling !== null && ' · ' + money(ceiling) + ' at most with Happy hour'}</p>
  </div>
}
