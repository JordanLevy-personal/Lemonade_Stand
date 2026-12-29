import { accounts, feedback } from '../game/season/insights'
import { exportSheet } from '../game/season/book'
import type { RecordSheet, Session } from '../game/season/book'
import { perkInfo, supplySavings } from '../game/season/market'
import { standings, variants } from '../game/season/season'
import type { Day, Season } from '../game/season/season'
import { change, fruit, icons, money, pct, weather } from './ui'
import { Scores } from './Setup'

function advice(day: Day, end: boolean) {
  const { sold, soldOut, tooPricey, lostToRival, plan, quote } = day.results[0]
  if (end && plan.cups > sold) return 'You finished with ' + (plan.cups - sold) + ' unsold cups. Only cash counts in the final standings.'
  if (end && !plan.cups) return 'You stayed closed on the final day.'
  if (!plan.cups) return 'The stand stayed closed. Your supplies carried over.'
  if (plan.price < quote.unitCost) return 'Each sale brought in less than a fresh cup cost. Try raising your price or trimming the mix.'
  if (soldOut > 0) return 'People were waiting after you sold out. Try a larger batch or a higher price.'
  if (tooPricey > day.market.visitors / 3) return 'Too many customers passed on the price. Try a closer weather mix or charge less.'
  if (lostToRival > sold) return 'Rivals won over the crowd. Compare their flavors and prices below.'
  if (sold < plan.cups) return 'You have supplies left for tomorrow. A smaller batch would leave you more cash.'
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
    <summary>Daily ledger · #{config.seed}</summary>
    <table><thead><tr><th>Day</th><th>Drink</th><th>Price</th><th>Sold</th><th>Profit</th><th>Cash Δ</th></tr></thead>
      <tbody>{history.map((day,i) => {
        const r = day.results[0]
        return <tr key={day.market.day}><td>{day.market.day} · {weather[day.market.weather]}</td>
          <td>{r.plan.cups ? fruit[r.plan.flavor] : 'Closed'}</td><td>{money(r.plan.price)}</td>
          <td>{r.sold}/{r.plan.cups}</td><td className={balances[i].profit < 0 ? 'loss' : 'gain'}>{change(balances[i].profit)}</td>
          <td className={balances[i].change < 0 ? 'loss' : 'gain'}>{change(balances[i].change)}</td></tr>
      })}</tbody>
    </table>
    <button onClick={save}>Download run data (.json)</button>
  </details>
}

export function Receipt({ session, records, advance }: {
  session: Session; records: RecordSheet[]; advance: () => void
}) {
  const { run } = session
  const day = run.history.at(-1)!
  const me = day.results[0]
  const end = run.history.length === run.config.days
  const balance = accounts(run).at(-1)!
  const net = me.stand.cash - day.starting[0].cash
  const rep = Math.round(me.stand.reputation) - Math.round(day.starting[0].reputation)
  const saved = supplySavings(day.starting[0], day.market, me.plan, me.quote)
  const matching = day.visits.filter(v => v.preferred === me.plan.flavor)
  const matchedSales = matching.filter(v => v.winner === 0).length
  const fee = day.picks[0] ? variants[run.config.variant].price : 0
  return <>
    <div className="news"><b>{end ? outcome(run) : 'Closing time'}</b>
      <span>{me.sold} of {me.plan.cups} sold · {change(net)} cash</span></div>
    <div className="ticket receipt">
      <div className="split">
        <div><h2>Day {day.market.day} receipt</h2>
          <div className="line">Sales <b>{money(me.revenue)}</b></div>
          <div className="line">Supplies <b>{money(-me.quote.spend)}</b></div>
          {!!fee && <div className="line">Upgrade <b>{money(-fee)}</b></div>}
          {!!balance.purchases && <div className="line">Equipment & scouting <b>{money(-balance.purchases)}</b></div>}
          <div className="line">Pantry at cost <b>{money(balance.pantry)}</b></div>
          {!!balance.waste && <div className="line">Unused flavoring <b>{money(balance.waste)}</b></div>}
          {!!balance.expired && <div className="line">Stock written off <b>{money(balance.expired)}</b></div>}
          <div className="line sum">Profit <b className={balance.profit < 0 ? 'loss' : 'gain'}>{change(balance.profit)}</b></div>
          <p>Profit includes the change in pantry value. Waste is already deducted.</p>
          <div className="line sum">Cash change <b className={net < 0 ? 'loss' : 'gain'}>{change(net)}</b></div>
        </div>
        <div><h2>{day.market.visitors} visitors</h2>
          {me.plan.cups > 0 ? <>
            <div className="line">Too pricey for their taste <b>{me.tooPricey}</b></div>
            {!!run.config.rivals.length && <div className="line">Chose a rival <b>{me.lostToRival}</b></div>}
            <div className="line">Turned away when sold out <b>{me.soldOut}</b></div>
            <div className="line sum">Bought from you <b>{me.sold}</b></div>
          </> : <p>You stayed closed.</p>}
        </div>
      </div>
      {feedback(run,day).map(note => <p key={note}>{note}</p>)}
      <p className="advice">{advice(day, end)}</p>
      <p>{me.sold ? pct(me.satisfaction) + ' satisfaction · ' : ''}{me.returning} returning buyers · Rep {rep > 0 ? '+' : ''}{rep}</p>
      {me.plan.cups > 0 && matching.length > 0 && <p>{matchedSales} of {matching.length} visitors who preferred {fruit[me.plan.flavor]} bought from you.</p>}
      {saved > 0 && <p><b>Upgrades saved {money(saved)}</b> on today’s supplies.</p>}
      {!!me.stand.perks.length && <div className="tools">{me.stand.perks.map(perk =>
        <details key={perk} className={me.effects[perk] ? 'active' : ''}>
          <summary>{icons[perk]} {perkInfo[perk].name} · {me.effects[perk] ?? 0} cups</summary>
          <p>{perkInfo[perk].description} Counts cups that got the benefit, including ones you might have sold anyway.</p>
        </details>)}</div>}
      {run.stands.length > 1 && <table><thead><tr>
        <th>Stand</th><th>Drink</th><th>Price</th><th>Sold</th><th>Cash</th>
      </tr></thead>
        <tbody>{standings(run).map(stand => {
          const i = run.stands.indexOf(stand)
          const r = day.results[i]
          return <tr key={stand.name}><td>{stand.name}</td>
            <td>{r.plan.cups ? fruit[r.plan.flavor] : 'Closed'}</td><td>{money(r.plan.price)}</td>
            <td>{r.sold}/{r.plan.cups}</td><td>{money(stand.cash)}</td></tr>
        })}</tbody>
      </table>}
      {day.picks.slice(1).some(Boolean) && <p>{day.picks.map((pick, i) =>
        i && pick ? day.results[i].stand.name + ' picked ' + perkInfo[pick].name : null).filter(Boolean).join(' · ')}</p>}
      {end && <Scores records={records} config={run.config}/>}
    </div>
    <div className="rail">
      <div>{end ? 'Final cash' : 'Cash tomorrow'}<b>{money(me.stand.cash)}</b></div>
      <button className="gold" onClick={advance}>{end ? 'Compare runs' : 'Next day'} →</button>
    </div>
  </>
}
