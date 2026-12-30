import type { ReactNode } from 'react'
import type { Session } from '../game/season/book'
import { askedOf, onSale } from '../game/season/market'
import { Park } from './Park'
import { Ledger } from './Receipt'
import type { useService } from './service'
import { money } from './ui'

// One day at the park, shared by solo runs and rooms. What the player can do
// about it (order, price, pause, move on) comes from whoever runs the clock.
// The street already shows the time, every price and who has sold out, so the
// panel below it only adds the money.
export function MarketDay({ session, service, description, openMenu, note, counter, pricing, transport, receipt, noon }: {
  session: Session; service: ReturnType<typeof useService>
  description: string; openMenu: () => void
  note?: ReactNode; counter: ReactNode; pricing?: ReactNode; transport: ReactNode; receipt: ReactNode; noon?: ReactNode
}) {
  const { run, draft } = session
  const { last, street, live, calling, now, visits, turn, call } = service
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
      <div className="ticket service">
        {pricing}
        <dl className="purses">{stands.map(stand => <div key={stand.name}><dt>{stand.name}</dt><dd>{money(stand.cash)}</dd></div>)}</dl>
      </div>
      <div className="rail">{transport}</div>
    </> : receipt}
    {!live && !!run.history.length && <Ledger session={session}/>}
  </>
}
