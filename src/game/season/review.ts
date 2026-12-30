import { _effectiveWtp } from '../engine'
import { again, cents, dayValue, dollars, equipment, mixes, people, verdicts } from './insights'
import type { Verdict } from './insights'
import { levered, modern, quote, supplySavings } from './market'
import { prices, scoutFee, variants } from './season'
import type { Season } from './season'
import { coolingFor, gearPrice, roomFor, roomIn, storeOvernight, warmRoom } from './storage'
import { flexible } from './types'

const keys = ['lemons', 'sugar', 'ice'] as const

export interface Books {
  name: string
  sold: number
  made: number
  // Takings per cup sold, across every price of the run.
  price: number | null
  start: number
  sales: number
  stock: number
  gear: number
  upgrades: number
  flyers: number
  scouting: number
  power: number
  cash: number
}
export interface Finding { title: string; detail: string; value: number | null }
export interface Review { books: Books[]; why: string; choices: Finding[] }

// Every dollar a stand took or spent. The start, plus sales, less the other
// columns, is its final cash.
function booksFor(run: Season, seat: number): Books {
  const days = run.history.map(d => ({ r: d.results[seat], pick: d.picks[seat] }))
  const sum = (f: (d: typeof days[number]) => number) => cents(days.reduce((n,d) => n + f(d), 0))
  const sold = sum(d => d.r.sold), sales = sum(d => d.r.revenue)
  return {
    name: run.stands[seat].name, sold, made: sum(d => d.r.quote.available), price: sold ? cents(sales / sold) : null,
    start: run.history[0].starting[seat].cash, sales, stock: sum(d => d.r.quote.spend),
    gear: sum(d => d.r.plan.equipment ? gearPrice(d.r.plan.equipment, d.r.plan.edition) : 0),
    upgrades: sum(d => d.pick ? variants[run.config.variant].price : 0),
    flyers: sum(d => d.r.plan.flyer ? prices.flyer : 0),
    scouting: sum(d => d.r.plan.scout === undefined ? 0 : scoutFee(d.r.plan)),
    power: sum(d => roomFor(d.r.plan).power),
    cash: run.stands[seat].cash,
  }
}

// The gap to the best rival is sales, less stock, less everything else.
function reason(books: Books[]) {
  const [me, ...others] = books
  const rival = others.sort((a,b) => b.cash - a.cash)[0]
  if (!rival) return ''
  const other = (b: Books) => b.gear + b.upgrades + b.flyers + b.scouting + b.power
  const sales = cents(me.sales - rival.sales), cups = me.sold - rival.sold
  const costs = [
    { gap: cents(me.stock - rival.stock), on: 'ingredients' },
    { gap: cents(other(me) - other(rival)), on: 'gear and extras' },
  ].filter(c => c.gap)
  const opening = !sales ? 'You and ' + rival.name + ' took the same in sales' :
    'You took ' + dollars(Math.abs(sales)) + (sales > 0 ? ' more' : ' less') + ' in sales than ' + rival.name +
    (cups ? ' on ' + Math.abs(cups) + (cups > 0 ? ' more' : ' fewer') + (Math.abs(cups) === 1 ? ' cup' : ' cups') : '')
  if (!costs.length) return opening + '.'
  const spent = costs.map(c => dollars(Math.abs(c.gap)) + (c.gap > 0 ? ' more' : ' less') + ' on ' + c.on).join(' and ')
  const net = costs.reduce((n,c) => n + c.gap, 0)
  return opening + (sales * net > 0 ? ', but spent ' : ', and spent ') + spent + '.'
}

// Each choice is judged on its own day by playing that day again without it.
// The same people come by in the same order. Later days are not replayed.
function choicesFor(run: Season): Finding[] {
  const { history } = run
  if (run.sealed || !history.every(d => modern(d.results[0].plan))) return []
  const found: Finding[] = []
  const without = (change: Parameters<typeof again>[5], applies: (i: number) => boolean) => cents(history.reduce((n,day,i) =>
    applies(i) ? n + dayValue(run, day, day.results[0]) - dayValue(run, day, again(run, day, 0, 'whatIf', {}, change).result) : n, 0))
  const mine = history.map(d => d.results[0])
  const end = run.stands[0]

  const days = (n: number) => n + (n === 1 ? ' day' : ' days')
  const results = history.map(d => verdicts(run, d))
  const judge = (title: string, verdicts: (Verdict | null)[], did: string, instead: string) => {
    const made = verdicts.filter(v => v?.gain != null)
    if (made.length) found.push({ title, value: cents(made.reduce((n,v) => n + v!.gain!, 0)),
      detail: did + ' on ' + days(made.length) + '. It beat ' + instead + ' on ' + made.filter(v => v!.gain! > 0).length + '.' })
  }
  judge('Price changes', results.map(r => r.prices), 'You changed your price', 'keeping the first one')
  if (flexible(run.config.rules)) judge('Extra cups at noon', results.map(r => r.noon), 'You made more', 'selling what you had')
  else judge('Noon calls', results.map(r => r.noon), 'You changed something', 'holding')
  if (mine.some(r => levered(r.plan))) {
    const poured = history.map(d => mixes(run, d)).filter(m => m !== null)
    const total = (f: (m: typeof poured[number]) => number) => poured.reduce((n,m) => n + f(m), 0)
    const share = (f: (m: typeof poured[number]) => number) => Math.round(100 * total(f) / total(m => m.crowd)) + '%'
    if (poured.length) found.push({ title: 'Recipe', value: cents(total(m => m.yours.value - m.plain.value)),
      detail: 'Your mixes won over ' + share(m => m.yours.won) + ' of people at your prices. A plain 2 / 2 / 2 every day would have won ' +
        share(m => m.plain.won) + ', and the crowd’s own favorite each day ' + share(m => m.favorite.won) + '.' })
    // An event changed the crowd's taste on these days. Did your mix follow?
    const moved = poured.flatMap(m => m.usual ? [{ ...m, usual: m.usual }] : [])
    const won = (f: (m: typeof moved[number]) => { won: number }) =>
      Math.round(100 * moved.reduce((n,m) => n + f(m).won, 0) / moved.reduce((n,m) => n + m.crowd, 0)) + '%'
    if (moved.length) found.push({ title: 'Reading the news', value: cents(moved.reduce((n,m) => n + m.yours.value - m.usual.value, 0)),
      detail: 'On ' + days(moved.length) + ' the crowd’s taste changed. Your mix won over ' + won(m => m.yours) +
        ' of people at your prices. An ordinary day’s mix would have won ' + won(m => m.usual) + '.' })
  }
  const printed = mine.filter(r => r.plan.flyer).length
  if (printed) {
    const guests = history.flatMap(d => d.visits.filter(v => v.flyer === 0))
    const cost = printed * prices.flyer
    found.push({ title: 'Flyers', value: cents(without({ invited: undefined }, i => !!history[i].starting[0].invited) - cost),
      detail: printed + (printed === 1 ? ' batch' : ' batches') + ' for ' + dollars(cost) + ' brought ' + people(guests.length) + '. ' +
        guests.filter(v => v.winner === 0).length + ' bought from you.' })
  }
  if (mine.some(r => r.quote.active.length)) {
    const value = history.reduce((n,day) => {
      const me = day.results[0]
      if (!me.quote.active.length) return n
      const { ready, result } = again(run, day, 0, 'withoutPlayerBoosts')
      return n + supplySavings(ready, day.market, me.plan, quote(ready, day.market, me.plan)) + dayValue(run, day, me) - dayValue(run, day, result)
    }, 0)
    found.push({ title: 'Upgrades', value: cents(value), detail: 'Extra sales and cheaper supplies, compared with having none.' })
  }
  const steps = Math.round((_effectiveWtp(1, end.reputation) - 1) * 100)
  found.push({ title: 'Reputation', value: without({ reputation: 50 }, i => history[i].starting[0].reputation !== 50),
    detail: 'You finished on ' + end.reputation + ', so people will pay ' + (steps ? Math.abs(steps) + '% ' + (steps > 0 ? 'more' : 'less') : 'the usual amount') +
      '. At 50 they pay the usual. At 100 they pay 15% more.' })
  const units = (['cooler','fridge','chest'] as const).filter(unit => mine.some(r => coolingFor(r.plan).includes(unit)))
  const cold = (title: string, group: typeof units, saved: number) => {
    const { edition } = mine[0].plan
    const bought = group.reduce((n,unit) => n + (mine.some(r => r.plan.equipment === unit) ? gearPrice(unit, edition) : 0), 0)
    const power = mine.reduce((n,r) => n + coolingFor(r.plan).filter(unit => group.includes(unit)).reduce((p,unit) => p + roomIn(unit, edition).power, 0), 0)
    found.push({ title, value: cents(saved - bought - power),
      detail: 'Without it, the same cups would have cost ' + dollars(saved) + ' more in ingredients. It cost ' + dollars(bought) + ' to buy and ' + dollars(power) + ' to run.' })
  }
  // Before edition 5 only one could run at a time, and either kept lemons.
  const saved = coldSavings(run)
  if (flexible(run.config.rules)) units.forEach(unit => cold(equipment[unit].name, [unit], unit === 'fridge' ? saved.lemons : saved.ice))
  else if (units.length) cold(units.map(unit => equipment[unit].name).join(' and '), units, saved.lemons + saved.ice)
  return found
}

// What more the same cups on the same days would have cost with a warm pantry.
// Any shortfall is bought that morning at that day's price.
export function coldSavings(run: Season, seat = 0) {
  const extra = { lemons: 0, sugar: 0, ice: 0 }
  let stock = run.history[0].starting[seat].inventory
  for (const { market, results } of run.history) {
    const { quote: bill, plan, sold, overnight } = results[seat]
    const left = { ...stock }
    for (const k of keys) {
      const had = stock[k] + bill.purchases[k]
      const short = Math.max(0, bill.available * plan.recipe[k] - had)
      extra[k] += short * market.prices[k]
      left[k] = Math.max(0, had + short - sold * plan.recipe[k])
    }
    // Sugar is the ants' business, so it follows what really happened.
    stock = overnight ? { ...storeOvernight(left, warmRoom, overnight.weather).kept, sugar: results[seat].stand.inventory.sugar } : left
  }
  return { lemons: cents(extra.lemons), ice: cents(extra.ice) }
}

// Shown once the market is over, when nobody has anything left to hide.
export function review(run: Season): Review {
  const books = run.stands.map((_,seat) => booksFor(run, seat))
  return { books, why: reason([...books]), choices: choicesFor(run) }
}
