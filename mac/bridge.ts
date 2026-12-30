// JavaScriptCore entry point. No browser globals or separate game simulation.
import { callNoon, closeDay, commitMorning, exportSheet, pack, planMorning, reprice, unpack } from '../src/game/season/book'
import type { Book, Draft } from '../src/game/season/book'
import { announcement, fitPlan, prepareOrder, createSeason, offersFor, standings, today, validPlan, variants } from '../src/game/season/season'
import type { Config, Day } from '../src/game/season/season'
import { askedOf, flavorInfo, onSale, perkInfo, priceCeiling, quote, supplySavings, takingsAt } from '../src/game/season/market'
import { events, newsFor, publicMarket } from '../src/game/season/events'
import { morning, accounts, aftermath, feedback, noonView, reputationTrail } from '../src/game/season/insights'
import { seatSession, waitingOn } from '../src/game/season/online'
import type { RoomView } from '../src/game/season/online'
import { emptyInventory } from '../src/game/engine'
import { lightFrames, promenade } from '../src/game/season/street'
import { soundtrack } from '../src/game/season/soundtrack'
import { flexible } from '../src/game/season/types'
import type { Flavor } from '../src/game/season/types'
import { postedPrice, tip, weather } from '../src/season/ui'

type Action =
  | { kind: 'load'; data: string } | { kind: 'start'; data: Config }
  | { kind: 'room'; data: { view: RoomView; saved?: { day: number; draft: Draft } } }
  // Extra cups to make at noon, if any.
  | { kind: 'draft'; data: Draft } | { kind: 'noon'; data: { flavor: Flavor; cups: number } | null }
  // Where the street is, in seconds. Everybody not served by then pays a new price.
  | { kind: 'price'; data: { price: number; clock: number } } | { kind: 'clock'; data: number }
  | { kind: 'open' | 'continue' | 'fit' | 'close' }

let book: Book = { session: null, records: [] }

function update(action: Action): Book {
  if (action.kind === 'start') return { ...book, session: planMorning(createSeason(action.data)) }
  if (action.kind === 'load') return unpack(action.data)
  // A room resolves its own days. The session here only prices and shows them.
  if (action.kind === 'room') return { session: seatSession(action.data.view, action.data.saved), records: [] }
  const s = book.session
  if (!s) throw Error('Start a market before opening.')
  const { run } = s
  if (action.kind === 'continue' && s.receipt && run.history.length < run.config.days) {
    return { ...book, session: planMorning(run) }
  }
  if (s.receipt) throw Error('Already closed for the day.')
  if (action.kind === 'noon') return callNoon(book, action.data ? { kind: 'more', ...action.data } : { kind: 'hold' })
  if (action.kind === 'price') return reprice(book, action.data.price, action.data.clock)
  if (action.kind === 'clock') return s.open ? { ...book, session: { ...s, clock: action.data } } : book
  if (action.kind === 'close') return closeDay(book)
  if (s.open) throw Error('The stand is open. Finish the day first.')
  if (run.sealed && action.kind === 'open') throw Error('The room opens the day.')
  if (action.kind === 'open') return commitMorning(book)
  const draft = action.kind === 'draft' ? action.data : s.draft
  if (draft.plan.edition !== s.draft.plan.edition || !validPlan(draft.plan) || (draft.pick && !offersFor(run,run.stands[0]).includes(draft.pick))) {
    throw Error('Check the batch and the upgrade.')
  }
  if (s.draft.plan.scout && draft.plan.scout !== s.draft.plan.scout) throw Error('Today’s scouting report is already booked.')
  const ready = prepareOrder(run, draft.plan, draft.pick ?? null)
  const plan = action.kind === 'fit' ? fitPlan(ready, today(run), draft.plan) : draft.plan
  return { ...book, session: { ...s, draft: { ...draft, plan } } }
}

// A day on the street, whole or stopped at noon. `sale` is the last price and
// the cups on each cart, `till` the takings after every sale and `paid` what
// each buyer was charged.
function traded(day: Day) {
  const street = promenade(day)
  return {
    street,
    ...(street.turn?.kind === 'shower' ? { shower:{ light:lightFrames('raining'), soundtrack:soundtrack([day.market]) } } : {}),
    reputation: reputationTrail(day),
    visits: day.visits.map((v,i) => ({
      id: Number(v.id.substring(9)), winner:v.winner, preferred:v.preferred, served:v.served, satisfaction:v.satisfaction,
      outOfStock:v.outOfStock, ...(v.winner === null ? { regular:false } :
        { regular:!!day.starting[v.winner].regulars[v.id], paid:askedOf(day,v.winner,i) }),
    })),
    results: day.results.map((r,i) => ({
      ...r, pick:day.picks[i], opening:day.starting[i].cash, repBefore:day.starting[i].reputation,
      sale:onSale(r), posted:postedPrice(r), till:Array.from({ length:r.sold+1 }, (_,n) => takingsAt(r,n)),
    })),
  }
}

function snapshot(candidate: Book) {
  const s = candidate.session
  const base = { records: candidate.records, save: s?.run.sealed ? '' : pack(candidate) }
  if (!s) return base
  const { run, draft, receipt, open, clock } = s
  const { config, stands, history } = run
  const last = history.at(-1)
  // A surprise is only in the street, at the moment it starts. After that it
  // is no secret, so the sky and the music here may follow.
  const turn = open && promenade(open).turn
  const market = publicMarket(receipt ? last!.market : today(run), !!turn && clock !== undefined && clock >= turn.time)
  const news = newsFor(market)
  const next = receipt && history.length < config.days ? newsFor(today(run)) : undefined
  const me = receipt ? last!.starting[0] : stands[0]
  const fee = variants[config.variant].price
  const morningRun = receipt ? {config, stands:last!.starting, history:history.slice(0,-1),
    ...(run.sealed ? {sealed:run.sealed} : {})} : run
  const ready = prepareOrder(morningRun, draft.plan, draft.pick ?? null)
  const balances = accounts(run)
  const bill = quote(ready, market, draft.plan)
  const offers = receipt ? [] : offersFor(run, me)
  const { plan } = draft
  const sorted = standings(run)
  return { ...base, game: {
    board: morning(morningRun, draft.plan, draft.pick ?? null),
    config, receipt, market, ...(news ? { bulletin:news } : {}), light: lightFrames(market.weather), weathertype: weather[market.weather], hint: tip[market.weather],
    soundtrack: soundtrack([...run.history.slice(0,market.day-1).map(day => day.market), market]),
    plan: { ...plan, extra: plan.extra ?? emptyInventory() }, pick: draft.pick ?? null,
    decided: !offers.length || draft.pick !== undefined, offers, fee, bill,
    perks: ready.perks, available: ready.cash, saved: supplySavings(ready,market,plan,bill),
    // An open stand already holds the takings of everybody in `closed`.
    stands: (open ? open.results.map(r => r.stand) : stands).map(({name,cash,reputation,inventory,seller}) => ({name,cash,reputation,inventory,seller})),
    names: sorted.map(s => s.name),
    tie: sorted.length > 1 && sorted[0].cash === sorted[1].cash && sorted[0].reputation === sorted[1].reputation,
    costs: Object.fromEntries(Object.keys(flavorInfo).map(id => [id,
      quote(ready,market,{...plan, second:undefined, flavor:id as keyof typeof flavorInfo, cups:1}).flavorCost])),
    ledger: history.map(day => {
      const r = day.results[0]
      const { event } = day.market
      return { balance:balances[day.market.day-1], day:day.market.day, weather:weather[day.market.weather], ...(event ? { event:events[event].name } : {}),
        flavor:r.plan.second ? r.plan.flavor + ' + ' + r.plan.second.flavor : r.plan.flavor,
        price:r.plan.price, posted:postedPrice(r), sold:r.sold, cups:r.quote.available, cash:r.stand.cash,
        change:r.stand.cash-day.starting[0].cash, pick:day.picks[0] }
    }),
    closed: receipt ? {
      ...traded(last!), feedback: feedback(run,last!), news: announcement(run)?.message ?? '', after: aftermath(run,last!),
      ...(next ? { bulletin:next } : {}),
    } : open ? { ...traded(open), feedback: [], news: '' } : null,
    // A live stand takes a new price at any time and stays open to the end.
    // Mornings saved before build 12 have no clock and were left at noon.
    ...(open ? { open: { clock, live: flexible(plan.edition), ceiling: priceCeiling(open.results[0]) } } : {}),
    ...(open?.waiting === undefined ? {} : { noon: noonView(open) }),
  }}
}

export function catalogs() { return JSON.stringify({ perks: perkInfo, variants }) }
export function exportRun() { return JSON.stringify(exportSheet(book.session!), null, 2) }
export function dispatch(input: string) {
  const action = JSON.parse(input) as Action
  const next = update(action)
  const data = JSON.stringify({ ...snapshot(next), ...(action.kind === 'room' ? { waiting: waitingOn(action.data.view) } : {}) })
  book = next
  return data
}
