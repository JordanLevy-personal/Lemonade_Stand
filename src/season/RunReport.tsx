import { useRef, useState } from 'react'
import type { Ref } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, usePlotArea, XAxis, YAxis } from 'recharts'
import { accounts } from '../game/season/insights'
import { recordRun } from '../game/season/book'
import { perkInfo } from '../game/season/market'
import type { Season } from '../game/season/season'
import { flavors } from '../game/season/types'
import { change, fruit, money, pct, weather } from './ui'

const metrics = ['Cash', 'Profit', 'Cups', 'Rep'] as const
type Metric = typeof metrics[number]
const inks = ['#04644f','#bd3054','#275bc6','#874803']
const lines = ['','5 3','2 3','8 3 2 3']

// activeLabel can reflect the previous hover, and WebKit snaps click to
// nearby paths. Use the finger's release point and the actual plot bounds.
function PlotBounds({ marker }: { marker:Ref<SVGRectElement> }) {
  const area = usePlotArea()
  return area ? <rect {...area} ref={marker} fill="none" aria-hidden="true"/> : null
}

// A day on the chart selects a row in the resolved ledger. No speculative
// replay, and both pitchers count toward the same sales and cash totals.
export function RunReport({ run }: { run:Season }) {
  const { stands, history } = run
  const [metric,setMetric] = useState<Metric>('Cash')
  const [index,setIndex] = useState(history.length-1)
  const plot = useRef<SVGRectElement>(null)
  const day = history[index]
  const balances = stands.map((_,seat) => accounts(run,seat))
  const data = history.map((d,i) => ({
    day:i+1,
    values:d.results.map((r,seat) => metric === 'Cash' ? r.stand.cash :
      metric === 'Profit' ? balances[seat][i].profit : metric === 'Rep' ? r.stand.reputation : r.sold),
  }))
  const report = recordRun(run)
  const receipts = history.map(d => d.results[0])
  const total = (f: (r:typeof receipts[number]) => number) => receipts.reduce((sum,r) => sum+f(r),0)
  const sales = total(r => r.revenue)
  const profit = report.cash-history[0].starting[0].cash
  const power = balances[0].reduce((n,d) => n+(d.power ?? 0),0)
  const spoiled = balances[0].reduce((n,d) => n+(d.spoiled ?? 0),0)
  const label = metric === 'Profit' ? change : metric === 'Cash' ? money : String
  return <section className="run-report" aria-label="Market report">
    <div className="line">
      <h2>Your {history.length} days</h2>
      <div className="segments">{metrics.map(m =>
        <button key={m} aria-pressed={metric===m} onClick={() => setMetric(m)}>{m}</button>)}</div>
    </div>
    <div className="results-chart" onPointerUp={event => {
      if (!event.isPrimary || event.button !== 0) return
      const bounds = plot.current?.getBoundingClientRect()
      if (!bounds?.width) return
      const fraction = (event.clientX - bounds.left) / bounds.width
      setIndex(Math.round(Math.max(0,Math.min(1,fraction)) * (history.length-1)))
    }}>
      <ResponsiveContainer width="100%" height={174} initialDimension={{ width:340, height:174 }}>
        <LineChart data={data} margin={{ top:9,right:16,left:0,bottom:0 }}>
          <CartesianGrid vertical={false} stroke="#dcd8bc"/>
          <XAxis dataKey="day" tickLine={false} tick={{fontSize:11}} minTickGap={10}/>
          <YAxis width={50} tickLine={false} tick={{fontSize:11}}
            domain={metric === 'Rep' ? [0,100] : ['auto','auto']}
            tickFormatter={n => metric === 'Cash' || metric === 'Profit' ? '$'+n : String(n)}/>
          <ReferenceLine x={index+1} stroke="#826344" strokeDasharray="3 2"/>
          {stands.map(({name},i) => <Line key={name} name={name} dataKey={'values['+i+']'} stroke={inks[i]}
            strokeDasharray={lines[i]} strokeWidth={i ? 2 : 3} dot={false} isAnimationActive={false}/>)}
          <PlotBounds marker={plot}/>
        </LineChart>
      </ResponsiveContainer>
    </div>
    <div className="line">
      <button aria-label="Previous report day" disabled={!index} onClick={() => setIndex(index-1)}>‹</button>
      <b aria-live="polite">Day {index+1} · {day.market.headline} · {weather[day.market.weather]}</b>
      <button aria-label="Next report day" disabled={index===history.length-1} onClick={() => setIndex(index+1)}>›</button>
    </div>
    {day.results.map(({plan,sold,stand},i) => <div className="day-result" key={stand.name}>
      <b><svg width="15" height="8" aria-hidden="true"><path d="M0 4h15" stroke={inks[i]} strokeWidth="4" strokeDasharray={lines[i]}/></svg> {stand.name}</b>
      <span>{plan.cups ? sold+'/'+plan.cups+' '+fruit[plan.flavor]+(plan.second ? ' + '+fruit[plan.second.flavor] : '')+
        ' · '+money(plan.price) : 'Closed'}</span>
      <b>{label(data[index].values[i])}</b>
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
