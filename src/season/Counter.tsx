import { useState } from 'react'
import { RangeSliderField } from '../RangeSliderField'
import { morning } from '../game/season/insights'
import { emptyInventory } from '../game/engine'
import { prepareOrder, drawDays, offersFor, today, variants } from '../game/season/season'
import { flavorInfo, perkInfo, quote, supplySavings } from '../game/season/market'
import type { Draft, Session } from '../game/season/book'
import { flavors } from '../game/season/types'
import type { Perk, Plan } from '../game/season/types'
import { change, fruit, icons, ingredients, money, tip } from './ui'

function Stepper({ label, value, edit, step = 1 }: {
  label: string; value: number; edit: (value: number) => void; step?: number
}) {
  const [text, setText] = useState<string>()
  const amount = step < 1
  const normalized = (v: number) => Math.max(0, amount ? Math.round(v * 100) / 100 : Math.floor(v))
  function changeBy(delta: number) {
    const n = normalized(value + delta)
    if (Number.isSafeInteger(Math.round(n * (amount ? 100 : 1)))) edit(n)
  }
  return <div className="stepper">
    <button aria-label={'Decrease ' + label} disabled={!value} onClick={() => changeBy(-step)}>−</button>
    <input aria-label={label} inputMode={amount ? 'decimal' : 'numeric'}
      value={text ?? (amount ? value.toFixed(2) : value)}
      onFocus={e => e.target.select()} onBlur={() => setText(undefined)}
      onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
      onChange={e => {
        const str = e.target.value.replace(',', '.')
        if (!(amount ? /^\d*\.?\d{0,2}$/ : /^\d*$/).test(str)) return
        const n = Number(str || '0')
        if (Number.isSafeInteger(Math.round(n * (amount ? 100 : 1)))) {
          setText(str)
          edit(normalized(n))
        }
      }}/>
    <button aria-label={'Increase ' + label} onClick={() => changeBy(step)}>+</button>
  </div>
}

export function Counter({ session, update, open }: {
  session: Session; update: (draft: Draft) => void; open: () => void
}) {
  const { run, draft } = session
  const { plan, pick } = draft
  const { cups, price, recipe, extra = emptyInventory() } = plan
  const market = today(run)
  const offers = offersFor(run, run.stands[0])
  const choosing = !!offers.length && pick === undefined
  const fee = variants[run.config.variant].price
  const stand = prepareOrder(run, plan, pick ?? null)
  const board = morning(run, plan, pick ?? null)
  const budget = run.stands[0].cash - board.cost
  const bill = quote(stand, market, plan)
  const saved = supplySavings(stand, market, plan, bill)
  const total = bill.spend + board.cost + (pick ? fee : 0)
  const days = drawDays(run.config.days)
  const next = days.find(d => d > market.day)
  const edit = (patch: Partial<Plan>) => update({ ...draft, plan: { ...plan, ...patch } })
  const choose = (p?: Perk | null) => update({ ...draft, pick: p })
  const remaining = stand.cash - bill.spend
  const warning = !bill.affordable ? 'Reduce the batch or remove extra supplies.' :
    !cups ? 'Closed today. No purchases or sales.' :
    price < bill.unitCost ? 'This price is below today’s cost per cup.' :
    market.day === run.config.days ? 'Final day. Unused supplies have no cash value.' :
    cups > market.visitors ? 'More cups than visitors. Unused base ingredients carry over.' : ''
  function fit() {
    let low = 0, high = Math.min(cups, market.visitors)
    while (low < high) {
      const mid = Math.ceil((low + high) / 2)
      if (quote(stand, market, { ...plan, cups: mid }).affordable) low = mid
      else high = mid - 1
    }
    edit({ cups: low })
  }
  return <>
    <div className="news"><b>{market.headline}</b><span>{tip[market.weather]}</span></div>
    <div className="ticket counter">
      {choosing && <div className="draft">
        <div className="line">
          <h2>Pick an upgrade · {fee ? money(fee) : 'Free'}</h2>
          <button onClick={() => choose(null)}>Pass</button>
        </div>
        <div className="choices">{offers.map(perk =>
          <button key={perk} disabled={fee > budget || plan.equipment === perk} onClick={() => choose(perk)}>
            <b>{icons[perk]} {perkInfo[perk].name}</b>{perkInfo[perk].description}
            {board.combos.filter(c => (c.a === perk && stand.perks.includes(c.b)) ||
              (c.b === perk && stand.perks.includes(c.a))).map(c => <small key={c.name}>{c.name} · {c.detail}</small>)}
          </button>)}</div>
        <p>{fee > budget ? 'Not enough cash. Pass to keep playing.' : 'Lasts all run. You can change your pick until you open.'}</p>
      </div>}
      {(!choosing && !!offers.length || !!stand.perks.length) && <div className="tools">
        {stand.perks.map(perk => <details className={bill.active.includes(perk) ? 'active' : ''} key={perk}>
          <summary>{icons[perk]} {perkInfo[perk].name} · {bill.active.includes(perk) ? 'Ready' : 'Idle'}</summary>
          <p>{perkInfo[perk].description}</p>
        </details>)}
        {saved > 0 && <b>Save {money(saved)} today</b>}
        {pick === null && <span>Passed</span>}
        {offers.length > 0 && !choosing && <button onClick={() => choose()}>Change pick</button>}
        {!offers.length && next && <span>Next pick on day {next}</span>}
      </div>}
      {board.combos.filter(c => stand.perks.includes(c.a) && stand.perks.includes(c.b)).map(c =>
        <p key={c.name}><b>{c.active ? 'Ready' : 'Idle'} · {c.name}</b> {c.detail}</p>)}
      <div className="line"><h2>Today’s lemonade</h2><span>Expected favorites</span></div>
      <div className="choices drinks">{flavors.map(f => <button key={f} className={f} aria-pressed={plan.flavor === f}
        onClick={() => edit({ flavor: f })}>
        <b>{fruit[f]}</b>
        <span>{market.demand[f]}% · {f === 'classic' ? 'Base' :
          '+' + money(quote(stand, market, { ...plan, cups: 1, flavor: f }).flavorCost)}</span>
      </button>)}</div>
      {market.day === 1 && <p className="flavor-tip">Customers pay more for their favorite. Buy flavoring for every cup you prepare.</p>}
      <div className="split"><div className="mix">
        <div className="line"><h3>Mix per cup</h3>
        </div>
        {board.recipes.length ? <details><summary>Past mixes · same weather</summary>
          <p>Lemons / sugar / ice</p>
          {board.recipes.map(r => <button key={r.day} onClick={() => edit({recipe:r.recipe})}>{r.label}</button>)}
        </details> : null}
        <p>{board.taste || 'After today, compare your mix with local tastes in this weather.'}</p>
        {ingredients.map((key, i) => <RangeSliderField key={key} label={['Lemons','Sugar','Ice'][i]}
          value={recipe[key]} min={i === 2 ? 0 : 0.1} max={5} step={i === 2 ? 1 : 0.1}
          onChange={n => edit({recipe: {...recipe, [key]: n}})}/>)}
      </div>
      <div className="batch">
        <div className="line"><h3>Set up shop</h3><span>{money(bill.unitCost)} / cup</span></div>
        <div className="line">Cups to stock <Stepper label="Cups to stock" value={cups} edit={cups => edit({ cups })}/></div>
        <div className="line">Price per cup <Stepper label="Price per cup" step={0.05} value={price} edit={price => edit({ price })}/></div>
        <div className="line recovery">
          <span>{board.breakEven === null ? 'Free cups won’t cover spend' : board.breakEven === 0 ? 'No spend to recover' :
            'Recover spend at ' + board.breakEven + (board.breakEven === 1 ? ' sale' : ' sales')}</span>
          <b className={price < bill.unitCost ? 'loss' : 'gain'}>{cups ? change(price - bill.unitCost) + ' per cup' : 'Closed'}</b>
        </div>
      </div></div>
      <div className="line"><b>Stock for {board.coverage} cups · {run.stands.length} {run.stands.length === 1 ? 'stand' : 'stands'}</b>
      </div>
      <div className="choices prices">{board.supplies.map(s => <div key={s.key}>
        <b>{s.key} {money(s.price)}</b><br/>{s.band}{s.trend}</div>)}</div>
      <details className="shopping">
        <summary>Shopping list · {money(bill.spend)} {pick && fee > 0 && '+ ' + money(fee) + ' upgrade'}</summary>
        <p>We buy what’s missing. Stock up at full price. Low and high mark the outer thirds of the market range. Changes are since yesterday. Only flavoring expires at close. Buy shows the total including extras.</p>
        <table><thead><tr><th>Supply</th><th>Each</th><th>Owned</th><th>Buy</th><th>Extra</th></tr></thead>
          <tbody>{ingredients.map(key => <tr key={key}><td>{key}</td>
            <td>{money(market.prices[key])}</td><td>{stand.inventory[key]}</td>
            <td>{bill.purchases[key]}</td><td><Stepper label={'Extra ' + key} value={extra[key]}
              edit={n => edit({extra: {...extra, [key]: n}})}/></td></tr>)}</tbody>
        </table>
        {flavorInfo[plan.flavor].cost > 0 && <p>{fruit[plan.flavor]} flavoring · {money(bill.flavorCost)} included</p>}
        <button onClick={() => edit({extra: emptyInventory()})}>Clear extras</button>
      </details>
      {run.config.variant !== 'classic' && <details className="shopping">
        <summary>Equipment shop {plan.equipment && '· ' + board.gear.find(g => g.key === plan.equipment)?.name}</summary>
        <p>Choose one today. Keep it all run. Change your mind until opening.</p>
        <div className="choices">{board.gear.map(g => <button key={g.key}
          aria-pressed={g.key === plan.equipment}
          disabled={g.owned || g.price > stand.cash + (board.gear.find(item => item.key === plan.equipment)?.price ?? 0)}
          onClick={() => edit({equipment:g.key === plan.equipment ? undefined : g.key})}>
          <b>{g.name} · {g.owned ? 'Owned' : plan.equipment === g.key ? 'Remove' : money(g.price)}</b>
          {g.description}</button>)}</div>
      </details>}
      {!!run.config.rivals.length && <div className="tools">
        {board.intel || <><b>Scout a stand · {money(board.scoutPrice)}</b>
          {run.stands.slice(1).map((s,i) => <button key={s.name} disabled={stand.cash < board.scoutPrice}
            onClick={() => {
              if (window.confirm('Reserve ' + money(board.scoutPrice) + ' to see today’s flavor and any previous recipe for ' + s.name + '? This cannot be undone.')) edit({scout:i+1})
            }}>{s.name}</button>)}</>}
      </div>}
      {warning && <div className="line warning" role="status">{warning}
        {!bill.affordable && <button onClick={fit}>Fit budget</button>}
      </div>}
    </div>
    <div className="rail">
      <div>Spend<b>{money(total)}</b></div><div>Cash left<b>{money(remaining)}</b></div>
      <button className="gold" disabled={!bill.affordable || choosing} onClick={open}>
        {choosing ? 'Pick or pass' : cups ? 'Open stand' : 'Stay closed'}</button>
    </div>
  </>
}
