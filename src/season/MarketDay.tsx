import type { ReactNode } from 'react'
import type { Session } from '../game/season/book'
import { today } from '../game/season/season'
import { Park } from './Park'
import { Ledger } from './Receipt'
import type { useService } from './service'
import { change, fruit, money } from './ui'

// One day at the park, shared by solo runs and rooms. What the player can do
// about it (order, pause, move on) comes from whoever runs the clock.
export function MarketDay({ session, service, elapsed, title, description, openMenu, note, counter, transport, receipt }: {
  session: Session; service: ReturnType<typeof useService>; elapsed: number; title: string
  description: string; openMenu: () => void
  note?: ReactNode; counter: ReactNode; transport: ReactNode; receipt: ReactNode
}) {
  const { run, draft } = session
  const { last, street, duration, live, visits, sold } = service
  const stands = service.stands!
  const market = session.receipt ? last!.market : today(run)
  const plans = session.receipt ? last!.results.map(r => r.plan) : [draft.plan]
  return <>
    <Park market={market} days={run.config.days} stands={stands} plans={plans}
      openMenu={openMenu} description={description}
      visits={visits} ended={session.receipt && !live} now={elapsed} street={live ? street : undefined}/>
    {note}
    {!session.receipt ? counter : live ? <>
      <div className="news"><b>{title}</b><span>Closing at 6 PM</span></div>
      <div className="ticket service">
        <progress value={elapsed} max={duration} aria-label="Day progress"/>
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
        <div>Sales<b>{change(sold(0) * plans[0].price)}</b></div>
        {transport}
      </div>
    </> : receipt}
    {!live && !!last && <Ledger session={session}/>}
  </>
}
