import { useRef, useState } from 'react'
import { RangeSliderField } from '../RangeSliderField'
import { Outlook, WeatherMark } from './Weather'
import { EventMark } from './Scenery'
import { newsFor } from '../game/season/events'
import { morning } from '../game/season/insights'
import { emptyInventory } from '../game/engine'
import { prepareOrder, drawDays, fitPlan, offersFor, today, variants } from '../game/season/season'
import { modern as isModern, perkInfo, quote, splitBatch, supplySavings } from '../game/season/market'
import { coolingFor, roomFor, roomIn, switchCold } from '../game/season/storage'
import type { Draft, Session } from '../game/season/book'
import { flavors, flexible } from '../game/season/types'
import type { Cooling, Flavor, Perk, Plan } from '../game/season/types'
import { change, fruit, icons, ingredients, money, tip, weather } from './ui'

export function Stepper({ label, value, edit, step = 1, disabled = false, onFocus, onBlur }: {
  label: string; value: number; edit: (value: number) => void; step?: number; disabled?: boolean
  onFocus?: () => void; onBlur?: () => void
}) {
  const [text, setText] = useState<string>()
  const amount = step < 1
  const normalized = (v: number) => Math.max(0, amount ? Math.round(v * 100) / 100 : Math.floor(v))
  function changeBy(delta: number) {
    const n = normalized(value + delta)
    if (Number.isSafeInteger(Math.round(n * (amount ? 100 : 1)))) edit(n)
  }
  return <div className="stepper">
    <button aria-label={'Decrease ' + label} disabled={disabled || !value} onClick={() => changeBy(-step)}>−</button>
    <input aria-label={label} disabled={disabled} inputMode={amount ? 'decimal' : 'numeric'}
      value={text ?? (amount ? value.toFixed(2) : value)}
      onFocus={e => { e.target.select(); onFocus?.() }} onBlur={() => { setText(undefined); onBlur?.() }}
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
    <button aria-label={'Increase ' + label} disabled={disabled} onClick={() => changeBy(step)}>+</button>
  </div>
}

export function Counter({ session, update, open, action = 'Open stand', waiting = false, scout }: {
  session: Session; update: (draft: Draft) => void; open: () => void
  action?: string; waiting?: boolean; scout?: (seat: number) => void
}) {
  const { run, draft } = session
  const { plan, pick } = draft
  const { cups, price, recipe, extra = emptyInventory(), second } = plan
  const gearShop = useRef<HTMLDetailsElement>(null)
  const reports = useRef<HTMLDivElement>(null)
  const originalSplit = useRef<Plan['second']>(undefined)
  const market = today(run)
  const news = newsFor(market)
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
    !cups ? 'Closed today. Gear, scouting and power still cost cash.' :
    price < bill.unitCost ? 'This price is below today’s cost per cup.' :
    market.day === run.config.days ? 'Final day. Unused supplies have no cash value.' :
    !news && cups > market.visitors + (stand.invited?.high ?? 0) ? 'More cups than visitors. Leftovers may spoil.' : ''
  const modern = isModern(plan)
  const { levers } = board
  const keepsIce = roomFor(plan).ice > 0
  const apart = flexible(plan.edition)
  // Sending back an appliance also switches it off.
  const cooled = coolingFor(plan).find(unit => unit === plan.equipment)
  const refund = cooled ? roomIn(cooled as Cooling, plan.edition).power : 0
  function changeGear(equipment: Plan['equipment']) {
    edit({ equipment, chill:cooled === 'cooler' ? undefined : plan.chill,
      cold:cooled && cooled !== 'cooler' ? switchCold(plan, cooled) : plan.cold, second: plan.equipment === 'pitcher' ? undefined : second })
  }
  const chooseFlavor = (flavor: Flavor) => edit({flavor,second:
    second?.flavor === flavor ? {...second,flavor:plan.flavor} : second})
  const nextFlavor = flavors.filter(f => f !== plan.flavor).sort((a,b)=>market.demand[b]-market.demand[a])[0]
  const gearbox = board.gear.find(item => item.key === plan.equipment)
  const canShop = run.config.variant !== 'classic'
  const crowded = run.stands.length > 1
  return <>
    <div className={news ? 'news event' : 'news'}>{news && <EventMark event={market.event!}/>}
      <b>{news?.title ?? (market.headline || weather[market.weather] + ' day')}</b><span>{news?.detail ?? tip[market.weather]}</span></div>
    <div className="ticket counter">
      <div className="line briefing">
        {modern && market.tomorrow ? <Outlook forecast={market.tomorrow} usual={run.config.rules === 6}/> :
          <b>{modern ? 'Last day · only cash counts' : 'Saved order · original rules for today'}</b>}
        {(canShop || crowded) && <button onClick={() => {
          const panel = gearShop.current
          if (panel) {
            panel.open = true
            panel.querySelector('summary')?.focus()
          } else reports.current?.focus()
          const destination = panel ?? reports.current
          destination?.scrollIntoView?.({block:'center'})
        }}>{canShop ? (crowded ? 'Gear & scouting' : 'Equipment shop') : 'Scout'}</button>}
      </div>
      {gearbox && <p className="gear-order">{gearbox.name} · {money(gearbox.price)} in order</p>}
      {modern && !market.tomorrow && !!run.config.rivals.length &&
        <p>Rivals may try a small premium batch or a volume sale.</p>}
      {board.news && <p className="rival-news">{board.news}</p>}
      {levers?.guests && <p className="rival-news guests">{levers.guests}</p>}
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
        <p>{fee > budget ? 'Not enough cash. Pass to keep playing.' : 'Lasts all run. You can change your pick until the day opens.'}</p>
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
      <div className="line"><h2>{second ? 'Lead pitcher' : 'Today’s lemonade'}</h2><span>Expected favorites</span></div>
      <div className="choices drinks">{flavors.map(f => <button key={f} className={f} aria-pressed={plan.flavor === f}
        onClick={() => chooseFlavor(f)}>
        <b>{fruit[f]}</b>
        <span>{market.demand[f]}% · {f === 'classic' ? 'Base' :
          '+' + money(quote(stand, market, { ...plan, second:undefined, cups: 1, flavor: f }).flavorCost)}</span>
        {!!board.wear[f] && <small>Fatigue −{board.wear[f]}¢</small>}
      </button>)}</div>
      {market.day === 1 && <p className="flavor-tip">Customers pay more for their favorite. Buy flavoring for every cup you prepare.</p>}
      {modern && market.day > 1 && <p className="flavor-tip">{bill.active.includes('special') ?
        'House special protects yesterday’s lead flavor.' : 'After two days with the same drink, budgets fall. Rest it for a day to reset.'}</p>}
      {board.pitcher && <div className="pitcher-bar">
        <div className="line"><b>Second pitcher</b>
          <button disabled={cups < 2} onClick={() => edit({second:second ? undefined :
            {flavor:nextFlavor,cups:Math.max(1,Math.round(cups/3))}})}>{second ? 'Use one flavor' : cups < 2 ? 'Stock 2+ cups' : 'Split batch'}</button>
        </div>
        {second && <>
          <div className="line"><span>Same mix and price</span><div className="segments">
            {flavors.filter(f => f !== plan.flavor).map(f => <button key={f} aria-pressed={f === second.flavor}
              aria-label={'Second pitcher ' + fruit[f]} onClick={() => edit({second:{...second,flavor:f}})}>{fruit[f]}</button>)}
          </div></div>
          {cups > 2 ? <RangeSliderField label="Second pitcher cups" value={second.cups} min={1} max={cups-1} step={1}
            displayValue={cups-second.cups + ' ' + fruit[plan.flavor] + ' · ' + second.cups + ' ' + fruit[second.flavor]}
            minLabel={'More ' + fruit[plan.flavor]} maxLabel={'More ' + fruit[second.flavor]}
            onChange={n => edit({second:{...second,cups:n}})}/> : <p>One of each flavor</p>}
        </>}
      </div>}
      <div className="split"><div className="mix">
        <div className="line"><h3>Mix per cup</h3>
        </div>
        {board.recipes.length ? <details><summary>Past mixes{news ? '' : ' · same weather'}</summary>
          <p>Lemons / sugar / ice</p>
          {board.recipes.map(r => <button key={r.day} onClick={() => edit({recipe:r.recipe})}>{r.label}</button>)}
        </details> : null}
        <p className="taste-reading">{board.taste ? 'Lemons / sugar / ice\n' + board.taste : board.tasting ?
          'Your first tasting kit reading arrives at closing.' : 'Use buyer reactions to refine your mix. The tasting kit gives exact readings.'}</p>
        {ingredients.map((key, i) => <RangeSliderField key={key} label={['Lemons','Sugar','Ice'][i]}
          value={recipe[key]} min={i === 2 ? 0 : 0.1} max={5} step={i === 2 ? 1 : 0.1}
          onChange={n => edit({recipe: {...recipe, [key]: n}})}/>)}
      </div>
      <div className="batch">
        <div className="line"><h3>Set up shop</h3><span>{money(bill.unitCost)} / cup{second ? ' avg' : ''}</span></div>
        <div className="line">Cups to stock <Stepper label="Cups to stock" value={cups}
          onFocus={() => { originalSplit.current = second }}
          onBlur={() => { originalSplit.current = undefined }}
          edit={n => edit(splitBatch({ ...plan, second:originalSplit.current ?? second },n))}/></div>
        <div className="line">Price per cup <Stepper label="Price per cup" step={0.05} value={price} edit={price => edit({ price })}/></div>
        <details className="rep-tip"><summary>{board.reputation}</summary>
          <p>At 50 reputation, aim above 75% satisfaction to grow. More ratings carry more weight. Higher scores take better ratings to keep.</p>
        </details>
        <div className="line recovery">
          <span className={board.breakEven === null || board.breakEven > cups ? 'loss' : undefined}>
            {board.breakEven === null ? 'Free cups won’t cover spend' : board.breakEven === 0 ? 'No spend to recover' :
              'Recover spend at ' + board.breakEven + (board.breakEven === 1 ? ' sale' : ' sales')}
            {board.breakEven !== null && board.breakEven > cups && ' · only ' + cups + ' stocked'}
          </span>
          {second ? <div>{bill.batches?.map(b =>
            <b key={b.flavor} className={'flavor-margin ' + b.flavor + (price<b.unitCost ? ' loss' : ' gain')}>
              {fruit[b.flavor]} {change(price-b.unitCost)} per cup</b>)}</div> :
            <b className={price < bill.unitCost ? 'loss' : 'gain'}>{cups ? change(price - bill.unitCost) + ' per cup' : 'Closed'}</b>}
        </div>
      </div></div>
      <div className="line"><b>{board.limit} · {run.stands.length} {run.stands.length === 1 ? 'stand' : 'stands'}</b>
      </div>
      {board.limitReason && <p className="limit">{board.limitReason}</p>}
      <div className="choices prices">{board.supplies.map(s => <div key={s.key}>
        <b>{s.key} {money(s.price)}</b><br/>{s.band}{s.trend}</div>)}</div>
      {board.risk && <p className="risk">{board.risk}</p>}
      {board.cooler && market.tomorrow && <div className="cooler">
        <label><input type="checkbox" checked={!!plan.chill} disabled={!plan.chill && stand.cash < board.power}
          onChange={e => edit({chill:e.target.checked})}/> Refrigerate tonight · {money(board.power)}</label>
        <p>{board.protection}</p>
      </div>}
      {!!levers?.cold.length && <div className="cooler">
        <div className="line"><b>Tonight</b>{!apart && <div className="segments" role="group" aria-label="Overnight storage">
          <button aria-pressed={!plan.cold} onClick={() => edit({cold:undefined})}>Off</button>
          {levers.cold.map(c => <button key={c.key} aria-pressed={plan.cold === c.key}
            disabled={plan.cold !== c.key && stand.cash + roomFor(plan).power < c.power}
            onClick={() => edit({cold:c.key})}>{c.name} {money(c.power)}</button>)}
        </div>}</div>
        {levers.cold.map(c => {
          const on = coolingFor(plan).includes(c.key)
          return apart ? <label key={c.key}><input type="checkbox" checked={on} disabled={!on && stand.cash < c.power}
            onChange={() => edit({cold:switchCold(plan,c.key)})}/><span><b>{c.name} on · {money(c.power)}</b>{c.detail}</span></label> :
            <p key={c.key}><b>{c.name}</b> {c.detail}</p>
        })}
      </div>}
      {levers?.flyer && <div className="flyers">
        <div className="line"><b>Flyers for tomorrow · {money(levers.flyer.price)}</b><div className="segments" role="group" aria-label="Flyers">
          <button aria-pressed={!plan.flyer} onClick={() => edit({flyer:undefined})}>None</button>
          {flavors.map(f => <button key={f} aria-label={'Print ' + fruit[f] + ' flyers'} aria-pressed={plan.flyer === f} disabled={!plan.flyer && stand.cash < levers.flyer!.price}
            onClick={() => edit({flyer:f})}>{fruit[f]}</button>)}
        </div></div>
        <p>Brings extra people who prefer the drink you print. They try you first. If you’ve sold out, they leave an unhappy rating.</p>
        <ul>{levers.flyer.ranges.map(r => <li key={r.weather}><WeatherMark kind={r.weather}/>{weather[r.weather]} {r.odds}%
          <b>{r.low} to {r.high}</b></li>)}</ul>
      </div>}
      <details className="shopping">
        <summary>Shopping list · {money(bill.spend)} {pick && fee > 0 && '+ ' + money(fee) + ' upgrade'}</summary>
        <p>Buy includes the shortfall and extras. Extras cost full price. Low and high mark the outer thirds of the price range. Flavoring expires at close.</p>
        <table><thead><tr><th>Supply</th><th>Each</th><th>Owned</th><th>Buy</th><th>Extra</th></tr></thead>
          <tbody>{ingredients.map(key => <tr key={key}><td>{key}</td>
            <td>{money(market.prices[key])}</td><td>{stand.inventory[key]}</td>
            <td>{bill.purchases[key]}</td><td>{modern && !extra[key] && (!market.tomorrow || !cups || (key === 'ice' && !keepsIce))
              ? (!market.tomorrow ? 'Last day' : !cups ? 'Closed' : 'Melts tonight')
              : <Stepper label={'Extra ' + key} value={extra[key]}
                edit={n => edit({extra: {...extra, [key]: n}})}/>}</td></tr>)}</tbody>
        </table>
        {bill.flavorCost > 0 && <p>Flavoring · {money(bill.flavorCost)} included</p>}
        {modern && !!extra.ice && !keepsIce && <p className="loss">Extra ice will melt. {levers ? 'Only a freezer keeps it.' : 'Switch on refrigeration or clear extras.'}</p>}
        {levers?.sugar && <p className={levers.sugar.includes('chance') ? 'loss' : undefined}>{levers.sugar}</p>}
        <button onClick={() => edit({extra: emptyInventory()})}>Clear extras</button>
      </details>
      {canShop && <details className="shopping" ref={gearShop}>
        <summary>Equipment shop {plan.equipment && '· ' + board.gear.find(g => g.key === plan.equipment)?.name}</summary>
        <p>Choose one today. Keep it all run. Change your mind until opening.</p>
        <div className="choices">{board.gear.map(g => <button key={g.key}
          aria-pressed={g.key === plan.equipment}
          disabled={g.owned || (plan.equipment !== g.key && (g.price > stand.cash + (gearbox?.price ?? 0) +
            refund || (!market.tomorrow && ['cooler','fridge','chest','jars'].includes(g.key))))}
          onClick={() => changeGear(g.key === plan.equipment ? undefined : g.key)}>
          <b>{g.name} · {g.owned ? 'Owned' : plan.equipment === g.key ? 'Remove' : money(g.price)}</b>
          {g.description}</button>)}</div>
      </details>}
      {crowded && <div className="tools reports" ref={reports} tabIndex={-1}>
        {board.intel ? <p role="status">{board.intel}</p> : <>
          <b>Scout a stand · {money(board.scoutPrice)}</b>
          <span>{board.scouting.hint}</span>
          {run.stands.slice(1).map((s,i) => <button key={s.name} disabled={stand.cash < board.scoutPrice || !board.scouting.open || waiting}
              onClick={() => {
                if (window.confirm('Reserve ' + money(board.scoutPrice) + ' to see ' + board.scouting.subject + ' for ' + s.name + '? One report today. This cannot be undone.')) (scout ?? (seat => edit({scout:seat})))(i+1)
              }}>{s.name}</button>)}
        </>}
      </div>}
      {warning && <div className="line warning" role="status">{warning}
        {!bill.affordable && <button onClick={() => edit(fitPlan(stand,market,plan))}>Fit budget</button>}
      </div>}
    </div>
    <div className="rail">
      <div>Spend<b>{money(total)}</b></div><div>Cash left<b>{money(remaining)}</b></div>
      <button className="gold" disabled={!bill.affordable || choosing || waiting} onClick={open}>
        {choosing ? 'Pick or pass' : cups ? action : 'Stay closed'}</button>
    </div>
  </>
}
