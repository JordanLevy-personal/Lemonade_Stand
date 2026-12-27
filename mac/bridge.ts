// JavaScriptCore entry point. No browser globals or separate game simulation.
import { commitMorning, exportSheet, pack, planMorning, unpack } from '../src/game/season/book'
import type { Book, Draft } from '../src/game/season/book'
import { prepareOrder, createSeason, offersFor, standings, today, validPlan, variants } from '../src/game/season/season'
import type { Config, Day } from '../src/game/season/season'
import { closingReputation, flavorInfo, perkInfo, quote, supplySavings } from '../src/game/season/market'
import { morning, accounts, feedback } from '../src/game/season/insights'
import { emptyInventory } from '../src/game/engine'
import { tip, weather } from '../src/season/ui'

type Action =
  | { kind: 'load'; data: string } | { kind: 'start'; data: Config }
  | { kind: 'draft'; data: Draft } | { kind: 'open' | 'continue' | 'fit' }

let book: Book = { session: null, records: [] }

function update(action: Action): Book {
  if (action.kind === 'start') return { ...book, session: planMorning(createSeason(action.data)) }
  if (action.kind === 'load') return unpack(action.data)
  const s = book.session
  if (!s) throw Error('Start a market before opening.')
  const { run } = s
  if (action.kind === 'continue' && s.receipt && run.history.length < run.config.days) {
    return { ...book, session: planMorning(run) }
  }
  if (s.receipt) throw Error('Already closed for the day.')
  if (action.kind === 'open') return commitMorning(book)
  const draft = action.kind === 'draft' ? action.data : s.draft
  if (!validPlan(draft.plan) || (draft.pick && !offersFor(run,run.stands[0]).includes(draft.pick))) {
    throw Error('Check the batch and the upgrade.')
  }
  if (s.draft.plan.scout && draft.plan.scout !== s.draft.plan.scout) throw Error('Today’s scouting report is already booked.')
  const ready = prepareOrder(run, draft.plan, draft.pick ?? null)
  const plan = { ...draft.plan }
  const market = today(run)
  if (action.kind === 'fit') {
    let low = 0, high = Math.min(plan.cups, market.visitors)
    while (low < high) {
      const mid = Math.ceil((low + high) / 2)
      if (quote(ready, market, { ...plan, cups: mid }).affordable) low = mid
      else high = mid - 1
    }
    plan.cups = low
  }
  return { ...book, session: { ...s, draft: { ...draft, plan } } }
}

// Project the closing score from the sips seen so far. Always recompute
// from opening reputation so decay is applied once, never once per cup.
function reputationTrail(day: Day) {
  const opening = day.starting[0].reputation
  let total = 0, sold = 0
  return day.visits.map((v, i) => {
    if (v.winner === 0) {
      total += v.satisfaction
      sold++
    }
    if (i === day.visits.length - 1) return day.results[0].stand.reputation
    return sold ? closingReputation(opening, Number((total / sold).toFixed(4)), sold) : opening
  })
}

function snapshot(candidate: Book) {
  const s = candidate.session
  const base = { records: candidate.records, save: pack(candidate) }
  if (!s) return base
  const { run, draft, receipt } = s
  const { config, stands, history } = run
  const last = history.at(-1)
  const market = receipt ? last!.market : today(run)
  const me = receipt ? last!.starting[0] : stands[0]
  const fee = variants[config.variant].price
  const morningRun = receipt ? {config, stands:last!.starting, history:history.slice(0,-1)} : run
  const ready = prepareOrder(morningRun, draft.plan, draft.pick ?? null)
  const balances = accounts(run)
  const bill = quote(ready, market, draft.plan)
  const offers = receipt ? [] : offersFor(run, me)
  const { plan } = draft
  const sorted = standings(run)
  return { ...base, game: {
    board: morning(morningRun, draft.plan, draft.pick ?? null),
    config, receipt, market, weathertype: weather[market.weather], hint: tip[market.weather],
    plan: { ...plan, extra: plan.extra ?? emptyInventory() }, pick: draft.pick ?? null,
    decided: !offers.length || draft.pick !== undefined, offers, fee, bill,
    perks: ready.perks, available: ready.cash, saved: supplySavings(ready,market,plan,bill),
    stands: stands.map(({name,cash,reputation,inventory}) => ({name,cash,reputation,inventory})),
    names: sorted.map(s => s.name),
    tie: sorted.length > 1 && sorted[0].cash === sorted[1].cash && sorted[0].reputation === sorted[1].reputation,
    costs: Object.fromEntries(Object.keys(flavorInfo).map(id => [id,
      quote(ready,market,{...plan, flavor:id as keyof typeof flavorInfo, cups:1}).flavorCost])),
    ledger: history.map(day => {
      const r = day.results[0]
      return { balance:balances[day.market.day-1], day:day.market.day, weather:weather[day.market.weather], flavor:r.plan.flavor,
        price:r.plan.price, sold:r.sold, cups:r.plan.cups, cash:r.stand.cash,
        change:r.stand.cash-day.starting[0].cash, pick:day.picks[0] }
    }),
    closed: receipt ? {
      feedback: feedback(run,last!),
      reputation: reputationTrail(last!),
      visits: last!.visits.map(v => ({
        id: Number(v.id.substring(9)), winner:v.winner, preferred:v.preferred, satisfaction:v.satisfaction,
        outOfStock:v.outOfStock, regular:v.winner !== null && !!last!.starting[v.winner].regulars[v.id]
      })),
      results: last!.results.map((r,i) => ({
        ...r, pick:last!.picks[i], opening:last!.starting[i].cash, repBefore:last!.starting[i].reputation,
      })),
    } : null,
  }}
}

export function catalogs() { return JSON.stringify({ perks: perkInfo, variants }) }
export function exportRun() { return JSON.stringify(exportSheet(book.session!), null, 2) }
export function dispatch(input: string) {
  const next = update(JSON.parse(input) as Action)
  const data = JSON.stringify(snapshot(next))
  book = next
  return data
}
