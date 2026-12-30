import { useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, ReactNode, Ref } from 'react'
import { Area, Bar, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, usePlotArea, XAxis, YAxis } from 'recharts'
import { accounts } from '../game/season/insights'
import { recordRun } from '../game/season/book'
import { perkInfo } from '../game/season/market'
import type { Season } from '../game/season/season'
import { flavors } from '../game/season/types'
import { change, drinks, fruit, money, pct, postedPrice, weather } from './ui'

const panels = ['Cash', 'Price & cost', 'Profit', 'Reputation'] as const
type Panel = typeof panels[number]
const panelKey = 'lemonade.report-panels'
const inks = ['#04644f','#bd3054','#275bc6','#874803']
const lines = ['','5 3','2 3','8 3 2 3']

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

// activeLabel can reflect the previous hover, and WebKit snaps click to
// nearby paths. Use the pointer's own position and the actual plot bounds.
function PlotBounds({ marker }: { marker?:Ref<SVGRectElement> }) {
  const area = usePlotArea()
  return area && marker ? <rect {...area} ref={marker} fill="none" aria-hidden="true"/> : null
}

// One panel of the stack. Every panel has the same days in the same places
// and its own single scale, so one line reads them all.
function Chart({ title, note, data, height, day, last, ticks, tick, marker, children }: {
  title:string; note:string; data:object[]; height:number; day:number; last:boolean
  ticks:number[]; tick:(n:number)=>string; marker?:Ref<SVGRectElement>; children:ReactNode
}) {
  return <figure aria-label={title}>
    <figcaption><b>{title}</b> {note}</figcaption>
    <ResponsiveContainer width="100%" height={height + (last ? 20 : 0)} initialDimension={{ width:340, height }}>
      <ComposedChart data={data} margin={{ top:6,right:8,left:0,bottom:2 }} accessibilityLayer={false}>
        <CartesianGrid vertical={false} stroke="#dcd8bc"/>
        <XAxis dataKey="day" scale="band" hide={!last} height={20} tickLine={false} tick={{fontSize:11}} minTickGap={10}/>
        <YAxis width={44} tickLine={false} axisLine={false} tick={{fontSize:11}} ticks={ticks}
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
  const plot = useRef<SVGRectElement>(null)
  const dragging = useRef(false)
  const day = history[index]
  const balances = stands.map((_,seat) => accounts(run,seat))
  const data = history.map((d,i) => {
    const { plan, quote, stand, sold, revenue } = d.results[0]
    // What a cup really went for, across both halves of the day.
    const price = !plan.cups ? null : sold ? revenue / sold : plan.price
    return { day:i+1, cash:d.results.map(r => r.stand.cash), rep:d.results.map(r => r.stand.reputation),
      profit:balances[0][i].profit, price, cost:plan.cups ? quote.unitCost : null, stand,
      margin:price === null ? null : [Math.min(price,quote.unitCost),Math.max(price,quote.unitCost)] }
  })
  const now = data[index]
  const report = recordRun(run)
  const receipts = history.map(d => d.results[0])
  const total = (f: (r:typeof receipts[number]) => number) => receipts.reduce((sum,r) => sum+f(r),0)
  const sales = total(r => r.revenue)
  const profit = report.cash-history[0].starting[0].cash
  const power = balances[0].reduce((n,d) => n+(d.power ?? 0),0)
  const spoiled = balances[0].reduce((n,d) => n+(d.spoiled ?? 0),0)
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
    <Line key={name} dataKey={field+'['+i+']'} stroke={inks[i]} strokeDasharray={lines[i]} strokeWidth={i ? 1.6 : 3}
      dot={false} isAnimationActive={false}/>).reverse()
  const dollars = (n:number) => (n < 0 ? '−$' : '$') + (Number.isInteger(n) ? Math.abs(n) : Math.abs(n).toFixed(2))
  const chart = (panel:Panel) => {
    const common = { data, day:index+1, last:panel === shown.at(-1), marker:panel === shown[0] ? plot : undefined }
    switch (panel) {
      case 'Cash': return <Chart key={panel} {...common} title="Cash" note={stands.length > 1 ? 'every stand' : 'at closing'} height={130}
        ticks={scale([0,...data.flatMap(d => d.cash)])} tick={dollars}>
        {everyone('cash')}</Chart>
      case 'Price & cost': return <Chart key={panel} {...common} title="Price and cost per cup" note="the gap is your margin" height={96}
        ticks={scale(data.flatMap(d => d.margin ?? []).concat(data.some(d => d.margin) ? [] : [0]))} tick={dollars}>
        <Area dataKey="margin" stroke="none" fill="#04644f" fillOpacity={0.16} isAnimationActive={false}/>
        <Line dataKey="cost" stroke="#874803" strokeWidth={1.8} strokeDasharray="5 3" dot={{ r:1.5, strokeDasharray:'' }} isAnimationActive={false}/>
        <Line dataKey="price" stroke="#04644f" strokeWidth={3} dot={{ r:1.5 }} isAnimationActive={false}/></Chart>
      case 'Profit': return <Chart key={panel} {...common} title="Profit" note="each day, after waste and gear" height={84}
        ticks={scale([0,...data.map(d => d.profit)])} tick={dollars}>
        <ReferenceLine y={0} stroke="#826344"/>
        <Bar dataKey="profit" maxBarSize={22} isAnimationActive={false}>{data.map(d =>
          <Cell key={d.day} fill={d.profit < 0 ? '#b02b43' : '#04644f'} fillOpacity={d.day === index+1 ? 1 : 0.55}/>)}</Bar></Chart>
      case 'Reputation': return <Chart key={panel} {...common} title="Reputation" note="out of 100" height={84}
        ticks={[0,50,100]} tick={String}>{everyone('rep')}</Chart>
    }
  }
  return <section className="run-report" aria-label="Market report">
    <div className="line"><h2>Your {history.length} days</h2></div>
    <div className="segments panels" role="group" aria-label="Charts">{panels.map(p =>
      <button key={p} aria-pressed={shown.includes(p)} onClick={() => toggle(p)}>{p}</button>)}</div>
    <div className="line">
      <button aria-label="Previous report day" disabled={!index} onClick={() => step(-1)}>‹</button>
      <b aria-live="polite">Day {index+1} · {day.market.headline} · {weather[day.market.weather]}</b>
      <button aria-label="Next report day" disabled={index===history.length-1} onClick={() => step(1)}>›</button>
    </div>
    <dl className="readout">
      <div><dt>Cash</dt><dd>{money(now.cash[0])}</dd></div>
      <div><dt>Price</dt><dd>{now.price === null ? 'Closed' : money(now.price)}</dd></div>
      <div><dt>Cost</dt><dd>{now.cost === null ? '—' : money(now.cost)}</dd></div>
      <div><dt>Margin</dt><dd>{now.price === null || now.cost === null ? '—' : change(now.price-now.cost)}</dd></div>
      <div><dt>Profit</dt><dd className={now.profit < 0 ? 'loss' : 'gain'}>{change(now.profit)}</dd></div>
      <div><dt>Rep</dt><dd>{now.rep[0]}</dd></div>
    </dl>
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
    {day.results.map((r,i) => <div className="day-result" key={r.stand.name}>
      <b><svg width="15" height="8" aria-hidden="true"><path d="M0 4h15" stroke={inks[i]} strokeWidth="4" strokeDasharray={lines[i]}/></svg> {r.stand.name}</b>
      <span>{r.plan.cups ? r.sold+'/'+r.quote.available+' '+drinks(r.plan)+' · '+postedPrice(r) : 'Closed'}</span>
      <b>{money(r.stand.cash)} <span className={balances[i][index].profit < 0 ? 'loss' : 'gain'}>{change(balances[i][index].profit)}</span></b>
    </div>)}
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
        <h3>Final cash · {money(report.cash)}</h3>
        <div className="line">Sales <b>{money(sales)}</b></div>
        <div className="line">Supplies, gear &amp; fees <b>{money(sales-profit)}</b></div>
        {!!power && <div className="line">Of that, refrigeration <b>{money(power)}</b></div>}
        {!!spoiled && <div className="line">Of that, spoiled stock <b>{money(spoiled)}</b></div>}
        <div className="line">Net profit <b>{change(profit)}</b></div>
      </div>
    </div>
    <details>
      <summary>Missed sales &amp; upgrade use</summary>
      <p>{total(r => r.soldOut)} turned away after selling out · {total(r => r.lostToRival)} chose a rival · {total(r => r.tooPricey)} found it too pricey</p>
      {report.picks.map(p => <div className="line" key={p}><span>{perkInfo[p].name}</span>
        <b>{total(r => r.effects[p] ?? 0)} {['press','freezer','value','tour'].includes(p) ? 'discounted cups' : 'qualifying sales'}</b>
      </div>)}
    </details>
  </section>
}
