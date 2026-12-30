import type { ReactNode } from 'react'
import type { Session } from '../game/season/book'
import { askedOf, onSale, takingsAt } from '../game/season/market'
import { dayProgress } from '../game/season/street'
import { Park } from './Park'
import { Ledger } from './Receipt'
import type { useService } from './service'
import { change, fruit, money } from './ui'

// One day at the park, shared by solo runs and rooms. What the player can do
// about it (order, pause, move on) comes from whoever runs the clock.
export function MarketDay({ session, service, title, description, openMenu, note, counter, pricing, transport, receipt, noon }: {
  session: Session; service: ReturnType<typeof useService>; title: string
  description: string; openMenu: () => void
  note?: ReactNode; counter: ReactNode; pricing?: ReactNode; transport: ReactNode; receipt: ReactNode; noon?: ReactNode
}) {
  const { run, draft } = session
  const { last, street, live, calling, now, visits, sold, turn, call } = service
  const stands = service.stands!
  const market = service.market!
  const open = session.receipt || live
  const plans = open ? last!.results.map(onSale) : [draft.plan]
  return <>
    <Park market={market} days={run.config.days} stands={stands} plans={plans}
      openMenu={openMenu} description={description}
      visits={visits} ended={session.receipt && !live} now={now} street={live ? street : undefined} call={call}
      rain={turn?.kind === 'shower' ? Math.min(1,(now-turn.time)/1.2) : 0}
      asked={(seat, index) => askedOf(last!, seat, index)}/>
    {note}
    {!open ? counter : calling ? noon : live ? <>
      <div className="news"><b>{title}</b><span>{session.open?.waiting !== undefined ? 'Your call at noon' : 'Closing at 6 PM'}</span></div>
      <div className="ticket service">
        <progress value={dayProgress(street!,now) * street!.duration} max={street!.duration} aria-label="Day progress"/>
        {pricing}
        {stands.map((stand, i) => <div key={stand.name} className="line">
          <b>{stand.name}</b>
          <span className="pour-count">{last!.results[i].quote.batches?.map(b =>
            <span key={b.flavor} className={b.flavor}>{fruit[b.flavor]} · {b.cups - visits!.filter(v =>
              v.winner === i && v.served === b.flavor).length} left</span>) ??
              (plans[i].cups ? fruit[plans[i].flavor] + ' · ' + (plans[i].cups - sold(i)) + ' left' : 'Closed')}</span>
          <b>{money(stand.cash)}</b>
        </div>)}
      </div>
      <div className="rail">
        <div>Sales<b>{change(takingsAt(last!.results[0],sold(0)))}</b></div>
        {transport}
      </div>
    </> : receipt}
    {!live && !!run.history.length && <Ledger session={session}/>}
  </>
}
