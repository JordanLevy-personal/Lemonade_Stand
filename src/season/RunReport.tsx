import { dayName } from '../game/season/events'
import { useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, ReactNode, Ref } from 'react'
import { Area, Bar, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, usePlotArea, XAxis, YAxis } from 'recharts'
import { recordRun } from '../game/season/book'
import { review } from '../game/season/review'
import type { Books } from '../game/season/review'
import { perkInfo } from '../game/season/market'
import { accounts, counted, equipment } from '../game/season/insights'
import type { Season } from '../game/season/season'
import { flavors } from '../game/season/types'
import type { DayResult } from '../game/season/types'
import { change, drinks, fruit, ingredients, money, pct, postedPrice, weather } from './ui'

const panels = ['Cash', 'Price', 'Cups', 'Profit', 'Reputation'] as const
type Panel = typeof panels[number]
const panelKey = 'lemonade.report-panels'
const inks = ['#04644f','#bd3054','#275bc6','#874803']
const lines = ['','5 3','2 3','8 3 2 3']

// Start, plus sales, less what was spent, is each stand's final cash.
const bookRows: [string, 'count'|'money'|'spent'|'total', (b:Books) => number|null][] = [
  ['Cups sold','count',b => b.sold], ['Cups made','count',b => b.made], ['Average price','money',b => b.price],
  ['Starting cash','money',b => b.start], ['Sales','money',b => b.sales], ['Ingredients','spent',b => b.stock], ['Gear','spent',b => b.gear],
  ['Upgrades','spent',b => b.upgrades], ['Flyers','spent',b => b.flyers], ['Scouting','spent',b => b.scouting],
  ['Electricity','spent',b => b.power], ['Final cash','total',b => b.cash],
]

const amount = (kind:string, n:number|null) => n === null ? '—' : kind === 'count' ? n : money(kind === 'spent' ? -n : n)

function remembered(): Panel[] {
  try {
    const saved = JSON.parse(localStorage.getItem(panelKey) ?? '[]') as string[]
    const shown = panels.filter(p => saved.includes(p))
    if (shown.length) return shown
  } catch { /* Any other value means the default. */ }
  return [...panels]
}

// Round steps that cover the numbers, so every gridline has a plain label.
function scale(values:number[]) {
  const low = Math.min(...values), high = Math.max(...values)
  const rough = Math.max(high-low,0.1)/3
  const size = 10**Math.floor(Math.log10(rough))
  const step = size * [1,2,5,10].find(n => n*size >= rough)!
  const first = Math.floor(low/step + 1e-9), last = Math.max(first+1,Math.ceil(high/step - 1e-9))
  return Array.from({ length:last-first+1 },(_,i) => Math.round((first+i)*step*100)/100)
}

// Ratings move a few points at a time, so the scale fits them closely.
const closeUp = (values:number[]) => scale([...values,Math.max(0,Math.max(...values)-3)])

function Key({ seat }: { seat:number }) {
  return <svg width="17" height="8" aria-hidden="true"><path d="M0 4h17" stroke={inks[seat]} strokeWidth="4" strokeDasharray={lines[seat]}/></svg>
}

// What a stand did on one day. The market is over, so nothing is held back.
function DayDetail({ r, cup }: { r:DayResult; cup:number|null }) {
  const { plan, quote, stand } = r
  const bought = [plan.equipment && plan.equipment in equipment ? equipment[plan.equipment as keyof typeof equipment].name : '',
    plan.flyer ? fruit[plan.flyer] + ' flyers' : ''].filter(Boolean)
  const owned = stand.perks.map(p => perkInfo[p].name)
  return <div className="day-detail">
    {plan.cups ? <>
      <p><b>{r.sold} of {quote.available} sold</b> · {drinks(plan)} · {postedPrice(r)}</p>
      <p>Mix {ingredients.map(k => plan.recipe[k]+' '+k).join(', ')} · {money(cup ?? quote.unitCost)} a cup to make · {r.sold ? pct(r.satisfaction)+' happy' : 'no ratings'}</p>
      <p>{r.lostToRival} chose another stand · {r.tooPricey} found it too pricey · {r.soldOut} came after it sold out</p>
    </> : <p><b>Closed</b></p>}
    {!!bought.length && <p>Bought {bought.join(' and ')}</p>}
    {!!owned.length && <p>Upgrades: {owned.join(', ')}</p>}
  </div>
}

// activeLabel can reflect the previous hover, and WebKit snaps click to
// nearby paths. Use the pointer's own position and the actual plot bounds.
function PlotBounds({ marker }: { marker?:Ref<SVGRectElement> }) {
  const area = usePlotArea()
  return area && marker ? <rect {...area} ref={marker} fill="none" aria-hidden="true"/> : null
}

// One panel of the stack. Every panel has the same days in the same places
// and its own single scale, so one line reads them all.
function Chart({ title, note, values, data, height, day, last, ticks, tick, marker, children }: {
  title:string; note:string; values:ReactNode; data:object[]; height:number; day:number; last:boolean
  ticks:number[]; tick:(n:number)=>string; marker?:Ref<SVGRectElement>; children:ReactNode
}) {
  return <figure aria-label={title}>
    <figcaption><span><b>{title}</b> {note}</span><span className="values">{values}</span></figcaption>
    <ResponsiveContainer width="100%" height={height + (last ? 20 : 0)} initialDimension={{ width:340, height }}>
      <ComposedChart data={data} margin={{ top:6,right:8,left:0,bottom:8 }} accessibilityLayer={false}>
        <CartesianGrid vertical={false} stroke="#dcd8bc"/>
        <XAxis dataKey="day" scale="band" hide={!last} height={20} tickLine={false} tick={{fontSize:11}} minTickGap={10}/>
        <YAxis width={44} interval={0} tickLine={false} axisLine={false} tick={{fontSize:11}} ticks={ticks}
          domain={[ticks[0],ticks.at(-1)!]} tickFormatter={tick}/>
        <ReferenceLine x={day} stroke="#826344" strokeDasharray="3 2"/>
        {children}
        <PlotBounds marker={marker}/>
      </ComposedChart>
    </ResponsiveContainer>
  </figure>
}

// A day on the charts selects a row in the resolved ledger. No speculative
// replay, and both pitchers count toward the same sales and cash totals.
export function RunReport({ run }: { run:Season }) {
  const { stands, history } = run
  const [shown,setShown] = useState(remembered)
  const [index,setIndex] = useState(history.length-1)
  const [seat,setSeat] = useState(0)
  const plot = useRef<SVGRectElement>(null)
  const dragging = useRef(false)
  const day = history[index]
  const balances = stands.map((_,seat) => accounts(run,seat))
  const { books, why, choices } = useMemo(() => review(run),[run])
  const data = history.map((d,i) => {
    const { plan, quote, sold, revenue } = d.results[seat]
    // What a cup really went for, across both halves of the day.
    const price = !plan.cups ? null : sold ? revenue / sold : plan.price
    // At the prices you paid for the ingredients, some of them days earlier.
    const cost = balances[seat][i].cup
    return { day:i+1, cash:d.results.map(r => r.stand.cash), rep:d.results.map(r => r.stand.reputation), sold, unsold:quote.available-sold,
      profit:balances[seat][i].profit, price, cost,
      margin:price === null || cost === null ? null : [Math.min(price,cost),Math.max(price,cost)] }
  })
  const now = data[index]
  const report = recordRun(run)
  const receipts = history.map(d => d.results[0])
  const total = (f: (r:typeof receipts[number]) => number) => receipts.reduce((sum,r) => sum+f(r),0)
  const step = (by:number) => setIndex(i => Math.max(0,Math.min(history.length-1,i+by)))
  function toggle(panel:Panel) {
    const next = panels.filter(p => p === panel ? !shown.includes(p) : shown.includes(p))
    if (!next.length) return
    setShown(next)
    try { localStorage.setItem(panelKey,JSON.stringify(next)) } catch { /* The choice lasts until reload. */ }
  }
  function read(event:PointerEvent) {
    const bounds = plot.current?.getBoundingClientRect()
    if (!event.isPrimary || !bounds?.width) return
    const fraction = (event.clientX - bounds.left) / bounds.width
    setIndex(Math.max(0,Math.min(history.length-1,Math.floor(fraction * history.length))))
  }
  function key(event:KeyboardEvent) {
    const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
    if (!by) return
    event.preventDefault()
    step(by)
  }
  const everyone = (field:'cash'|'rep') => stands.map(({name},i) =>
    <Line key={name} dataKey={field+'['+i+']'} stroke={inks[i]} strokeDasharray={lines[i]} strokeWidth={i === seat ? 3 : 1.6}
      dot={false} isAnimationActive={false}/>).reverse()
  const dollars = (n:number) => (n < 0 ? '−$' : '$') + (Number.isInteger(n) ? Math.abs(n) : Math.abs(n).toFixed(2))
  const who = seat ? stands[seat].name : 'yours'
  const each = (values:string[]) => values.map((v,i) => <span key={stands[i].name} aria-label={stands[i].name+' '+v}><Key seat={i}/> {v}</span>)
  const chart = (panel:Panel) => {
    const common = { data, day:index+1, last:panel === shown.at(-1), marker:panel === shown[0] ? plot : undefined }
    switch (panel) {
      case 'Cash': return <Chart key={panel} {...common} title="Cash" note="at closing" values={each(now.cash.map(money))} height={130}
        ticks={scale([0,...data.flatMap(d => d.cash)])} tick={dollars}>
        {everyone('cash')}</Chart>
      case 'Price': return <Chart key={panel} {...common} title="Price and cost" note={'per cup, '+who} height={96}
        values={now.price === null || now.cost === null ? 'Closed' : <><span className="price">{money(now.price)}</span> <span className="cost">{money(now.cost)} cost</span></>}
        ticks={scale(data.flatMap(d => d.margin ?? []).concat(data.some(d => d.margin) ? [] : [0]))} tick={dollars}>
        <Area dataKey="margin" stroke="none" fill="#04644f" fillOpacity={0.16} isAnimationActive={false}/>
        <Line dataKey="cost" stroke="#874803" strokeWidth={1.8} strokeDasharray="5 3" dot={{ r:1.5, strokeDasharray:'' }} isAnimationActive={false}/>
        <Line dataKey="price" stroke="#04644f" strokeWidth={3} dot={{ r:1.5 }} isAnimationActive={false}/></Chart>
      case 'Cups': return <Chart key={panel} {...common} title="Cups" note={who} height={84}
        values={now.price === null ? 'Closed' : now.sold+' sold, '+now.unsold+' left'} ticks={scale([0,...data.map(d => d.sold+d.unsold)])} tick={String}>
        <Bar dataKey="sold" stackId="cups" fill="#04644f" maxBarSize={22} isAnimationActive={false}/>
        <Bar dataKey="unsold" stackId="cups" fill="#e3a63c" maxBarSize={22} isAnimationActive={false}/></Chart>
      case 'Profit': return <Chart key={panel} {...common} title="Profit" note={'each day, '+who} height={84}
        values={<span className={now.profit < 0 ? 'loss' : 'gain'}>{change(now.profit)}</span>}
        ticks={scale([0,...data.map(d => d.profit)])} tick={dollars}>
        <ReferenceLine y={0} stroke="#826344"/>
        <Bar dataKey="profit" maxBarSize={22} isAnimationActive={false}>{data.map(d =>
          <Cell key={d.day} fill={d.profit < 0 ? '#b02b43' : '#04644f'} fillOpacity={d.day === index+1 ? 1 : 0.55}/>)}</Bar></Chart>
      case 'Reputation': return <Chart key={panel} {...common} title="Reputation" note="" values={each(now.rep.map(String))} height={120}
        ticks={closeUp(data.flatMap(d => d.rep))} tick={String}>{everyone('rep')}</Chart>
    }
  }
  return <section className="run-report" aria-label="Market report">
    <div className="line"><h2>Where the money went</h2></div>
    {why && <p className="why">{why}</p>}
    <div className="books-scroll"><table className="books">
      <thead><tr><td/>{books.map((b,i) => <th key={b.name} scope="col"><Key seat={i}/> {b.name}</th>)}</tr></thead>
      <tbody>{bookRows.filter(([,,read]) => books.some(b => read(b))).map(([label,kind,read]) => <tr key={label} className={kind}>
        <th scope="row">{label}</th>{books.map(b => <td key={b.name}>{amount(kind,read(b))}</td>)}</tr>)}</tbody>
    </table></div>
    {!!choices.length && <><div className="line"><h2>What your choices did</h2></div>
      <p>Each day played again without that choice, with the same people walking by.</p>
      {choices.map(c => <div className="choice" key={c.title}><b>{c.title}</b>
        {c.value !== null && <b className={c.value <= -0.005 ? 'loss' : c.value >= 0.005 ? 'gain' : undefined}>{change(c.value)}</b>}<p>{c.detail}</p></div>)}</>}
    <div className="line"><h2>Day by day</h2></div>
    <div className="segments panels" role="group" aria-label="Charts">{panels.map(p =>
      <button key={p} aria-pressed={shown.includes(p)} onClick={() => toggle(p)}>{p}</button>)}</div>
    <div className="line">
      <button aria-label="Previous report day" disabled={!index} onClick={() => step(-1)}>‹</button>
      <b aria-live="polite">Day {index+1} · {[dayName(day.market),weather[day.market.weather]].filter(Boolean).join(' · ')}</b>
      <button aria-label="Next report day" disabled={index===history.length-1} onClick={() => step(1)}>›</button>
    </div>
    <div className="stand-picker" role="group" aria-label="Stand to inspect">{day.results.map((r,i) =>
      <button key={r.stand.name} aria-pressed={i === seat} onClick={() => setSeat(i)}><Key seat={i}/> {r.stand.name}</button>)}</div>
    <DayDetail r={day.results[seat]} cup={balances[seat][index].cup}/>
    <div className="results-chart" role="slider" tabIndex={0} aria-label="Report day" aria-valuemin={1} aria-valuemax={history.length}
      aria-valuenow={index+1} aria-valuetext={'Day '+(index+1)+', cash '+money(now.cash[0])+', profit '+change(now.profit)}
      onKeyDown={key} onPointerDown={event => {
        if (event.button !== 0) return
        dragging.current = true
        event.currentTarget.setPointerCapture?.(event.pointerId)
        read(event)
      }} onPointerMove={event => { if (dragging.current) read(event) }}
      onPointerUp={() => { dragging.current = false }} onPointerCancel={() => { dragging.current = false }}>
      {shown.map(chart)}
    </div>
    <div className="split totals">
      <div>
        <h3>{report.sales} cups sold</h3>
        {flavors.map(f => {
          const n = total(r => r.sales ? r.sales[f] ?? 0 : r.plan.flavor === f ? r.sold : 0)
          return <div className="line" key={f}><span>{fruit[f]}</span>
            <progress aria-label={fruit[f]+' cups sold'} className={f} max={Math.max(1,report.sales)} value={n}/><b>{n}</b></div>
        })}
        <div className="line">Satisfaction <b>{report.sales ? pct(report.satisfaction) : 'No sales'}</b></div>
        <div className="line">Returning purchases <b>{total(r => r.returning)}</b></div>
      </div>
      <div>
        <h3>Sales you missed</h3>
        <div className="line">Chose another stand <b>{total(r => r.lostToRival)}</b></div>
        <div className="line">Came after you sold out <b>{total(r => r.soldOut)}</b></div>
        <div className="line">Found you too pricey <b>{total(r => r.tooPricey)}</b></div>
        {!!report.picks.length && <h3>Upgrades in action</h3>}
        {report.picks.map(p => <div className="line" key={p}>{perkInfo[p].name}
          <b>{counted(total(r => r.effects[p] ?? 0), ['press','freezer','value','tour'].includes(p) ? 'discounted cup' : 'qualifying sale')}</b></div>)}
      </div>
    </div>
  </section>
}
