import type { ReactNode } from 'react'
import { accounts, aftermath, counted, equipment, feedback } from '../game/season/insights'
import { exportSheet } from '../game/season/book'
import { events, newsFor } from '../game/season/events'
import type { RecordSheet, Session } from '../game/season/book'
import { perkInfo, supplySavings } from '../game/season/market'
import { announcement, prices, standings, today, variants } from '../game/season/season'
import type { Day, Season } from '../game/season/season'
import { change, drinks, fruit, icons, money, pct, postedPrice, weather } from './ui'
import { EventMark } from './Scenery'
import { Scores } from './Setup'
import { RunReport } from './RunReport'

function advice(day: Day, end: boolean) {
  const { sold, soldOut, tooPricey, lostToRival, plan, quote } = day.results[0]
  const cups = quote.available
  if (end && cups > sold) return 'You finished with ' + (cups - sold) + ' unsold cups. Only cash counts in the final standings.'
  if (end && !plan.cups) return 'You stayed closed on the final day.'
  if (!plan.cups) return 'The stand stayed closed. Check the pantry before restocking.'
  if (plan.price < quote.unitCost) return 'Each sale brought in less than a fresh cup cost. Try raising your price or trimming the mix.'
  if (soldOut > 0 && sold < cups) return 'One flavor ran out while the other sat. Try shifting the split.'
  if (soldOut > 0) return 'People were waiting after you sold out. Try a larger batch or a higher price.'
  if (tooPricey > day.visits.length / 3) return 'Too many customers passed on the price. Try ' +
    (newsFor(day.market) ? 'a mix this crowd likes' : 'a closer weather mix') + ' or charge less.'
  if (lostToRival > sold) return 'Rivals won over the crowd. Compare their flavors and prices below.'
  if (sold < cups) return 'You have supplies left for tomorrow. A smaller batch would leave you more cash.'
  return 'You sold the entire batch and kept up with demand.'
}

function outcome(run: Season) {
  const [first, second] = standings(run)
  if (!second) return 'Run complete · ' + money(first.cash)
  if (first.cash === second.cash && first.reputation === second.reputation) return 'Tie for first!'
  return first === run.stands[0] ? 'You won the market!' : first.name + ' won the market'
}

export function Ledger({ session }: {session: Session}) {
  const { config, history } = session.run
  const balances = accounts(session.run)
  function save() {
    const a = document.createElement('a')
    const data = new Blob([JSON.stringify(exportSheet(session), null, 2)], {type:'application/json'})
    a.href = URL.createObjectURL(data)
    a.download = 'market-' + config.seed + '-' + config.variant + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return <details className="ledger">
    <summary>Daily ledger{config.seed ? ' · #' + config.seed : ''}</summary>
    <table><thead><tr><th>Day</th><th>Drink</th><th>Price</th><th>Sold</th><th>Profit</th><th>Cash Δ</th></tr></thead>
      <tbody>{history.map((day,i) => {
        const r = day.results[0]
        const { event } = day.market
        return <tr key={day.market.day}><td>{day.market.day} · {weather[day.market.weather]}{event && <small>{events[event].name}</small>}</td>
          <td>{drinks(r.plan)}</td><td>{postedPrice(r)}</td>
          <td>{r.sold}/{r.quote.available}</td><td className={balances[i].profit < 0 ? 'loss' : 'gain'}>{change(balances[i].profit)}</td>
          <td className={balances[i].change < 0 ? 'loss' : 'gain'}>{change(balances[i].change)}</td></tr>
      })}</tbody>
    </table>
    <button onClick={save}>Download run data (.json)</button>
  </details>
}

export function Receipt({ session, records, advance, action }: {
  session: Session; records: RecordSheet[]; advance: () => void; action?: ReactNode
}) {
  const { run } = session
  const day = run.history.at(-1)!
  const me = day.results[0]
  const end = run.history.length === run.config.days
  const balance = accounts(run).at(-1)!
  const net = me.stand.cash - day.starting[0].cash
  const rep = Math.round(me.stand.reputation) - Math.round(day.starting[0].reputation)
  const levers = !!run.config.rules
  // Since edition 4 the perk line above the scores counts supplies too.
  const saved = levers ? 0 : supplySavings(day.starting[0], day.market, me.plan, me.quote)
  const { noon, prices:priced, mix, profit, flyers, ants, event } = aftermath(run, day)
  const pantry = Math.round((balance.pantry - balance.brought) * 100) / 100
  const printed = me.plan.flyer ? prices.flyer : 0
  const late = me.noon?.spend ?? 0
  const rival = announcement(run)
  const tomorrow = end ? undefined : today(run)
  const news = tomorrow && newsFor(tomorrow)
  const night = me.overnight
  const power = balance.power ?? 0
  const fee = day.picks[0] ? variants[run.config.variant].price : 0
  return <>
    <div className="news"><b>{end ? outcome(run) : 'Closing time'}</b>
      <span>{me.sold} of {me.quote.available} sold · {change(net)} cash</span></div>
    <div className="ticket receipt">
      {end && <RunReport run={run}/>}
      {event && <div className="verdict event"><EventMark event={day.market.event!}/><div><b>{event.title}</b><p>{event.detail}</p></div></div>}
      {[priced,noon].map(v => v && <div className="verdict" key={v.title}><div className="line"><b>{v.title}</b>
        {v.gain !== null && <b className={v.gain < 0 ? 'loss' : 'gain'}>{change(v.gain)}</b>}</div><p>{v.detail}</p></div>)}
      <div className="split">
        <div><h2>Day {day.market.day} receipt</h2>
          <div className="line">Sales <b>{money(me.revenue)}</b></div>
          <div className="line">Ingredients bought <b>{money(late-me.quote.spend)}</b></div>
          {!!late && <div className="line">Ingredients at noon <b>{money(-late)}</b></div>}
          {!!fee && <div className="line">Upgrade <b>{money(-fee)}</b></div>}
          {balance.purchases > power + printed + 0.001 && <div className="line">Gear & scouting <b>{money(power+printed-balance.purchases)}</b></div>}
          {!!printed && <div className="line">Flyers for tomorrow <b>{money(-printed)}</b></div>}
          {!!power && <div className="line">Electricity <b>{money(-power)}</b></div>}
          <div className="line sum">Cash today <b className={net < 0 ? 'loss' : 'gain'}>{change(net)}</b></div>
          {!!pantry && <div className="line">{pantry < 0 ? 'Used up from earlier days' : 'Kept for later days'} <b>{change(pantry)}</b></div>}
          <div className="line sum">Profit <b className={balance.profit < 0 ? 'loss' : 'gain'}>{change(balance.profit)}</b></div>
          {profit && <p>{profit}</p>}
        </div>
        <div><h2>{day.visits.length} visitors</h2>
          {me.plan.cups > 0 ? <>
            <div className="line">Too pricey for their taste <b>{me.tooPricey}</b></div>
            {run.stands.length > 1 && <div className="line">Chose a rival <b>{me.lostToRival}</b></div>}
            <div className="line">Turned away when sold out <b>{me.soldOut}</b></div>
            <div className="line sum">Bought from you <b>{me.sold}</b></div>
          </> : <p>You stayed closed.</p>}
          {flyers && <p className="flyer-result">{flyers}</p>}
          {mix && <div className="mix-result"><h3>Your recipe</h3>
            <p>How many of the {mix.crowd} people would have paid your price for each mix.</p>
            {([['Yours',mix.yours],[mix.yardstick,mix.plain],['Closest to the crowd',mix.favorite]] as const).map(([name,n]) =>
              <div className="line" key={name}><span>{name}</span><progress aria-label={name} max={mix.crowd} value={n}/><b>{n}</b></div>)}
            <p>{mix.note}</p></div>}
        </div>
      </div>
      {night && <div className="overnight">
        <h3>Overnight · {weather[night.weather]} tomorrow</h3>
        <p>{night.percent}% loss on exposed lemons. Lost {night.lost.lemons} lemons and {night.lost.ice} ice.
          {!!power && ' Cold storage saved ' + night.saved.lemons + ' lemons and ' + night.saved.ice + ' ice.'}</p>
        {ants && <div className="ants"><svg viewBox="0 0 240 16" aria-hidden="true">{Array.from({length:9},(_,i) =>
          <g key={i} transform={'translate(' + (14+i*26) + ' ' + (8 + (i%2 ? 2 : -2)) + ')'}><path d="M-4-5l2 10M1-5v10M5-5L3 5" stroke="#3b2320" fill="none"/>
            <circle cx="-5" r="3"/><circle r="2"/><circle cx="5" r="2.5"/></g>)}</svg><b>{ants}</b></div>}
        <b>Kept {me.stand.inventory.lemons} lemons · {me.stand.inventory.sugar} sugar · {me.stand.inventory.ice} ice</b>
      </div>}
      {news && <div className="rival-news bulletin"><EventMark event={tomorrow.event!}/><div><b>Tomorrow · {news.title}</b><p>{news.detail}</p></div></div>}
      {rival && <p className="rival-news"><b>Tomorrow</b> · {rival.message}</p>}
      {me.quote.batches?.map(b => <div key={b.flavor} className="line">
        <b className={'flavor-margin ' + b.flavor}>{fruit[b.flavor]} · {me.sales?.[b.flavor] ?? 0}/{b.cups} sold</b>
        <span>{day.visits.filter(v => v.winner === 0 && v.served === b.flavor && v.preferred === b.flavor).length} got their favorite</span>
      </div>)}
      {feedback(run,day).map(note => <p key={note}>{note}</p>)}
      <p className="advice">{advice(day, end)}</p>
      <p>{me.sold ? pct(me.satisfaction) + ' satisfaction · ' : ''}{me.returning} returning buyers · Rep {rep > 0 ? '+' : ''}{rep}</p>
      {me.plan.cups > 0 && !me.quote.batches && <p>{day.visits.filter(v => v.winner === 0 && v.preferred === me.plan.flavor).length} buyers got their favorite.</p>}
      {saved > 0 && <p><b>Upgrades saved {money(saved)}</b> on today’s supplies.</p>}
      {!!me.stand.perks.length && <div className="tools">{me.stand.perks.map(perk =>
        <details key={perk} className={me.effects[perk] ? 'active' : ''}>
          <summary>{icons[perk]} {perkInfo[perk].name} · {counted(me.effects[perk] ?? 0, 'cup')}</summary>
          <p>{perkInfo[perk].description} Counts cups that got the benefit, including ones you might have sold anyway.</p>
        </details>)}</div>}
      {run.stands.length > 1 && <table><thead><tr>
        <th>Stand</th><th>Drink</th><th>Price</th><th>Sold</th><th>Cash</th>
      </tr></thead>
        <tbody>{standings(run).map(stand => {
          const i = run.stands.indexOf(stand)
          const r = day.results[i]
          return <tr key={stand.name}><td>{stand.name}</td>
            <td>{drinks(r.plan)}</td><td>{postedPrice(r)}</td>
            <td>{r.sold}/{r.quote.available}</td><td>{money(stand.cash)}</td></tr>
        })}</tbody>
      </table>}
      {day.picks.slice(1).some(Boolean) && <p>{day.picks.map((pick, i) =>
        i && pick ? day.results[i].stand.name + ' picked ' + perkInfo[pick].name : null).filter(Boolean).join(' · ')}</p>}
      {day.results.map(({stand,plan}) => {
        const item = plan.equipment
        return item && item !== 'press' && item !== 'freezer' &&
          <p key={stand.name}>{stand.name} bought {equipment[item].name}.</p>
      })}
      {end && <Scores records={records} config={run.config}/>}
    </div>
    <div className="rail">
      <div>{end ? 'Final cash' : 'Cash tomorrow'}<b>{money(me.stand.cash)}</b></div>
      {action ?? <button className="gold" onClick={advance}>{end ? 'Compare runs' : 'Next day'} →</button>}
    </div>
  </>
}
