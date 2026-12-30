import { defaultBalanceConfig } from '../balance'
import { emptyInventory } from '../engine'
import { nextInt } from '../rng'
import { calendar } from './calendar'
import { announced, events } from './events'
import { forecast, levered, marketFor, modern, onSale, pairs, quote, resolveDay, resolveMorning, splitBatch, validSplit } from './market'
import { coolingFor, gearPrice, prices, roomFor } from './storage'
import { choosePerk, rivalInfo, rivalIntent, rivalPlan, rivalSupplies } from './rivals'
import { arriving, flavors, flexible, perks, sellers } from './types'
import type { Announcement, Equipment, Market, NoonCall, Perk, Plan, PriceChange, Resolution, Seller, Stand, Strategy, Variant } from './types'
import type { Recipe } from '../types'

export const variants = {
  classic: { name: 'No upgrades', description: 'Win on the drink alone.', price: 0 },
  draft: { name: 'Free picks', description: 'Pick one of three for free.', price: 0 },
  invest: { name: 'Paid picks', description: 'Spend $2 per pick or pass.', price: 2 },
} satisfies Record<Variant, { name: string; description: string; price: number }>

export const strategies: Strategy[] = ['bargain', 'premium', 'seasonal']
export interface Config {
  seed: number
  days: 7 | 14 | 30
  rivals: Strategy[]
  variant: Variant
  // Fixed when the run starts. Without it a run keeps edition 3 rules, which
  // is every game saved before there was a noon call, and every room. Rules 5
  // let prices change all day and gave the fridge and freezer separate jobs.
  // Rules 6 brought events.
  rules?: 4 | 5 | 6
}
// What a new solo market plays on web and iPhone.
export const newestRules = 6
export interface Move {
  plan: Plan
  pick: Perk | null
}
export interface Day extends Resolution {
  market: Market
  starting: Stand[]
  offers: Perk[][]
  picks: (Perk | null)[]
  announcement?: Announcement
}
export interface Person {
  name: string
  seller: Seller
}
export interface Season {
  config: Config
  history: Day[]
  stands: Stand[]
  // Online, the market number stays with the room until the last day closes.
  // These are the only things a player's device would have derived from it.
  sealed?: { market: Market; offers: Perk[]; panel: Recipe[]; notes: string[] }
}

export function drawDays(days: Config['days']): number[] {
  return days === 7 ? [1, 4] : days === 14 ? [1, 4, 8, 11] : [1, 5, 10, 15, 20, 25]
}

export function createSeason(config: Config, people?: Person[]): Season {
  if (!Number.isInteger(config.seed) || config.seed <= 0 || config.seed > 0xffffffff ||
    ![7, 14, 30].includes(config.days) || ![undefined, 4, 5, 6].includes(config.rules) || !Object.hasOwn(variants, config.variant) ||
    !config.rivals.every(s => strategies.includes(s)) || new Set(config.rivals).size !== config.rivals.length) {
    throw new Error('Invalid market setup.')
  }
  if (people && (people.length < 2 || people.length > 4 || config.rivals.length ||
    new Set(people.map(p => p.name.toLowerCase())).size !== people.length ||
    new Set(people.map(p => p.seller)).size !== people.length || !people.every(p => sellers.includes(p.seller)))) {
    throw new Error('A room needs two to four people, each with their own name and seller.')
  }
  const owners: { name: string; seller?: Seller }[] = people ?? ['You', ...config.rivals.map(s => rivalInfo[s].name)].map(name => ({ name }))
  const stands = owners.map(({ name, seller }) => ({
    name, ...(seller ? { seller } : {}), cash: defaultBalanceConfig.startingMoney, reputation: defaultBalanceConfig.startingReputation,
    inventory: emptyInventory(), perks: [], regulars: {},
  }))
  return { config, history: [], stands }
}

export function today(run: Season): Market {
  if (run.sealed) return run.sealed.market
  const market = marketFor(run.config.seed, run.history.length + 1, run.stands.length)
  if (market.day < run.config.days) market.tomorrow = forecast(run.config.seed, market.day, run.stands.length)
  if ((run.config.rules ?? 3) < 6) return market
  const event = calendar(run.config.seed)[run.history.length]
  return { ...market, headline: event && announced(event) ? events[event].name : '', ...(event ? { event } : {}) }
}

// First week's two offers never overlap. Later rounds rotate through the
// remaining tools in seeded order. Skipping a purchase doesn't reroll an offer.
export function offersFor(run: Season, stand: Stand): Perk[] {
  if (run.sealed) return run.sealed.offers
  const { seed, days, variant } = run.config
  const round = drawDays(days).indexOf(run.history.length + 1)
  if (round < 0 || variant === 'classic') return []
  const deck = [...perks]
  let rng = { seed: seed ^ 0x7456c2d1 }
  for (let i = deck.length - 1; i > 0; --i) {
    const [j, next] = nextInt(rng, i + 1)
    const swap = deck[i]
    deck[i] = deck[j]
    deck[j] = swap
    rng = next
  }
  const offset = round * 3 % deck.length
  const available = [...deck.slice(offset), ...deck.slice(0, offset)].filter(p => !stand.perks.includes(p))
  const hand = available.slice(0, 3)
  if (run.history.at(-1)?.results[0].plan.edition !== undefined) {
    const match = available.find(p => pairs.some(({ a,b }) =>
      (a === p && stand.perks.includes(b)) || (b === p && stand.perks.includes(a))))
    if (match && !hand.includes(match)) hand[2] = match
  }
  return hand
}

export function applyPick(stand: Stand, pick: Perk | null, fee: number): Stand {
  if (!pick) return stand
  if (stand.perks.includes(pick) || fee > stand.cash) throw new Error('Upgrade unavailable.')
  return { ...stand, cash: Math.round((stand.cash - fee) * 100) / 100, perks: [...stand.perks, pick] }
}

export { prices }
export const shop: Equipment[] = ['cooler', 'pitcher', 'tasting']

export function gearFor(run: Season): Equipment[] {
  return run.config.rules ? ['fridge', 'chest', 'jars', 'pitcher', 'tasting'] : shop
}
// Overnight gear has nothing to do after the last close.
const nightly: Equipment[] = ['cooler', 'fridge', 'chest', 'jars']

export function scoutFee(plan: Plan) {
  return modern(plan) ? 0.5 : prices.scout
}

// Computer rivals take the seats after the people.
export function isPerson(run: Season, seat: number) {
  return seat < run.stands.length - run.config.rivals.length
}

export function purchaseCost(plan: Plan) {
  const total = (plan.equipment ? gearPrice(plan.equipment, plan.edition) : 0) + (plan.scout !== undefined ? scoutFee(plan) : 0) +
    roomFor(plan).power + (plan.flyer ? prices.flyer : 0)
  return Math.round(total * 100) / 100
}

// Preview uses the same transaction as resolution. No debit to the opening
// stand until commit. Scouting is locked into the saved plan once revealed.
export function prepareOrder(run: Season, plan: Plan, pick: Perk | null, seat = 0) {
  const { equipment, scout, flyer } = plan
  const units = coolingFor(plan)
  const last = run.history.length + 1 >= run.config.days
  const stand = applyPick(run.stands[seat], pick, variants[run.config.variant].price)
  if (scout !== undefined && (!Number.isInteger(scout) || scout < 0 || scout === seat || scout >= run.stands.length)) {
    throw Error('Choose a rival in this market.')
  }
  if (scout !== undefined && isPerson(run, scout) && !run.history.length) throw Error('There is nothing to scout on the first day.')
  const ready = { ...stand }
  if (equipment !== undefined) {
    if (run.config.variant === 'classic') throw Error('Equipment unavailable.')
    if (equipment === 'press' || equipment === 'freezer') {
      if (modern(plan) || stand.perks.includes(equipment)) throw Error('Equipment unavailable.')
      ready.perks = [...stand.perks, equipment]
    } else {
      if (!gearFor(run).includes(equipment) || ready[equipment] || (!modern(plan) && equipment !== 'tasting') ||
        (last && nightly.includes(equipment))) {
        throw Error('Equipment unavailable.')
      }
      ready[equipment] = true
    }
  }
  if (units.length && (!units.every(unit => ready[unit]) || !modern(plan) || last)) {
    throw Error('Refrigeration needs a cooler and another market day.')
  }
  if (flyer && (!levered(plan) || last)) throw Error('There is nobody to invite after the last day.')
  if (plan.second && !ready.pitcher) throw Error('Buy a second pitcher to split the batch.')
  const cost = purchaseCost(plan)
  if (cost > stand.cash) throw Error('Not enough cash for these purchases.')
  ready.cash = Math.round((stand.cash - cost) * 100) / 100
  return ready
}

function speakingSeat(run: Season) {
  return run.config.rivals.length && run.history.length ?
    1 + (run.config.seed + run.history.length - 1) % run.config.rivals.length : 0
}

export function rivalOrder(run: Season, seat: number, edition: Plan['edition'] = run.config.rules ?? 3) {
  const stand = run.stands[seat]
  const market = today(run)
  const strategy = run.config.rivals[seat - 1]
  const fee = variants[run.config.variant].price
  const pick = choosePerk(strategy, stand, market, offersFor(run, stand), fee)
  const ready = applyPick(stand, pick, fee)
  if (edition && edition >= 3) {
    // A day with an event says little about the next one.
    const usual = run.history.findLast(d => !d.market.event)
    const intent = rivalIntent(run.config.seed, seat, strategy, ready, market,
      run.history.at(-1)?.results, seat === speakingSeat(run), edition, usual?.results[seat])
    const plan = rivalSupplies(run, seat, ready, market, intent.plan)
    return { pick, ready:prepareOrder(run,plan,pick,seat), plan, move:intent.move }
  }
  return { pick, ready, plan: rivalPlan(strategy, ready, market, run.history.at(-1)?.results[seat]), move: undefined }
}

export function announcement(run: Season) {
  const seat = speakingSeat(run)
  return seat && run.history.length < run.config.days ? rivalOrder(run, seat).move : undefined
}

// The largest batch of this order the stand can pay for, visitors aside.
export function batchLimit(ready: Stand, market: Market, plan: Plan) {
  const fits = (cups: number) => quote(ready, market, splitBatch(plan, cups)).affordable
  let low = 0, high = 1
  while (fits(high)) {
    low = high
    high *= 2
  }
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2)
    if (fits(mid)) low = mid
    else high = mid
  }
  return low
}

export function fitPlan(ready: Stand, market: Market, plan: Plan) {
  // Nobody knows how many will turn up on a day with news.
  const people = announced(market.event) ? Infinity : market.visitors + (ready.invited?.high ?? 0)
  return splitBatch(plan, Math.min(plan.cups, people, batchLimit(ready, market, plan)))
}

const validPrice = (price: number) => price >= 0 && Number.isSafeInteger(Math.round(price * 100)) && Math.round(price * 100) / 100 === price

function validCall(call: NoonCall) {
  switch (call?.kind) {
    case 'hold': return true
    case 'price': return validPrice(call.price)
    case 'more': return flavors.includes(call.flavor) && Number.isSafeInteger(call.cups) && call.cups > 0
    default: return false
  }
}

// The street only moves on, so each price finds more people served, or at
// least more of them in view.
const validPrices = (changes: PriceChange[]) => Array.isArray(changes) && changes.every((change, i) => {
  const { at, price, time, underway = [] } = change
  const before = changes[i - 1] ?? { at: -1, time: 0 }
  return Number.isSafeInteger(at) && validPrice(price) && Number.isFinite(time) && time >= before.time &&
    at >= before.at && arriving(change) >= arriving(before) && (at > before.at || arriving(change) > arriving(before)) &&
    Array.isArray(underway) && underway.every(({ seat, direction }) => [0, 1, 2, 3].includes(seat) && Math.abs(direction) === 1)
})

export function validPlan(plan: Plan): boolean {
  const { edition, recipe, cups, price, extra } = plan
  const whole = (n: number) => Number.isSafeInteger(n) && n >= 0
  const levers = plan.cold !== undefined || plan.flyer !== undefined || plan.noon !== undefined
  const free = flexible(edition)
  return [undefined, 2, 3, 4, 5, 6].includes(edition) && !!validSplit(plan) &&
    (!levers || levered(plan)) && [undefined, 'fridge', 'chest', ...(free ? ['both'] : [])].includes(plan.cold) &&
    (plan.flyer === undefined || flavors.includes(plan.flyer)) &&
    (plan.noon === undefined || (validCall(plan.noon) && !(free && plan.noon.kind === 'price'))) &&
    (plan.prices === undefined || (free && validPrices(plan.prices))) &&
    (plan.chill === undefined || (typeof plan.chill === 'boolean' && edition === 3)) &&
    whole(cups) && flavors.includes(plan.flavor) && validPrice(price) &&
    (!extra || [extra.lemons, extra.sugar, extra.ice].every(whole)) &&
    [recipe.lemons, recipe.sugar].every(n => n >= 0.1 && n <= 5 && whole(n * 10)) &&
    whole(recipe.ice) && recipe.ice <= 5
}

export function starterPlan(run: Season): Plan {
  const market = today(run)
  const yesterday = run.history.at(-1)?.results[0]
  // Yesterday's carnival mix would be a poor start for an ordinary day.
  const last = run.history.findLast(d => !announced(d.market.event))?.results[0].plan
  const comparable = run.history.findLast(d => d.market.weather === market.weather && !d.market.event && d.results[0].sold)
  const share = market.visitors / run.stands.length
  const plan: Plan = {
    edition: run.config.rules ?? 3,
    recipe: last?.recipe ?? { lemons: 2, sugar: 2, ice: 2 },
    // The sign still says what it said when you closed.
    price: yesterday ? onSale(yesterday).price : 2,
    flavor: last?.flavor ?? 'classic',
    cups: comparable ? Math.min(market.visitors, Math.ceil(comparable.results[0].sold * 1.1)) :
      last?.cups ? Math.min(last.cups, Math.ceil(share * 1.5)) :
      Math.min(Math.ceil(market.visitors / run.stands.length), 10),
  }
  if (last?.second && plan.cups >= 2) {
    plan.second = { ...last.second, cups: Math.min(plan.cups - 1, Math.max(1, Math.round(last.second.cups * plan.cups / last.cups))) }
  }
  const fitted = (order: Plan) => {
    const ready = prepareOrder(run, order, null)
    return quote(ready, market, order).affordable ? order : fitPlan(ready, market, order)
  }
  // What you left plugged in stays on, even if the batch has to be smaller for
  // it. Before edition 5 you chose what to run every day.
  const cold = flexible(plan.edition) && market.day < run.config.days ? yesterday?.plan.cold : undefined
  if (cold && purchaseCost({ ...plan, cold }) <= run.stands[0].cash) {
    const chilled = fitted({ ...plan, cold })
    if (chilled.cups) return chilled
  }
  return fitted(plan)
}

// Everything a stand must satisfy before its order can open or lock in.
export function checkMove(run: Season, move: Move, seat: number): Stand {
  if (move.pick !== null && !offersFor(run, run.stands[seat]).includes(move.pick)) throw Error('Choose an offered upgrade or pass.')
  const ready = prepareOrder(run, move.plan, move.pick, seat)
  if (!validPlan(move.plan) || !quote(ready, today(run), move.plan).affordable) throw new Error('Check the order and available cash.')
  return ready
}

export function playDay(run: Season, move: Move): Season {
  return openDay(run, [move])
}

// People hold the first seats and send one move each. Computer rivals commit
// their own orders. Everyone resolves together against the same crowd.
function gather(run: Season, moves: Move[]) {
  const { stands, history, config } = run
  if (history.length >= config.days) throw new Error('Season complete.')
  if (run.sealed || moves.length + config.rivals.length !== stands.length) throw Error('The day needs an order from every stand.')
  const { edition } = moves[0].plan
  if (moves.some(m => m.plan.edition !== edition)) throw Error('Every stand must use the same rules.')
  if ((levered(moves[0].plan) ? edition : undefined) !== config.rules) throw Error('This market started under different rules.')
  const market = modern(moves[0].plan) ? today(run) : marketFor(config.seed, history.length + 1, stands.length)
  const offers = stands.map(s => offersFor(run, s))
  const people = moves.map((move, seat) => ({ ...move, ready: checkMove(run, move, seat) }))
  const others = config.rivals.map((_, i) => rivalOrder(run, moves.length + i, edition ?? 2))
  others.forEach(({ plan, ready }) => {
    if (!validPlan(plan) || !quote(ready, market, plan).affordable) throw new Error('Check the order and available cash.')
  })
  const all = [...people, ...others]
  const announcement = others.find(o => o.move)?.move
  return { ready: all.map(o => o.ready), plans: all.map(o => o.plan),
    day: { market, starting: stands, offers, picks: all.map(o => o.pick) }, ...(announcement ? { announcement } : {}) }
}

export function openDay(run: Season, moves: Move[]): Season {
  const { config, history } = run
  const { ready, plans, day, announcement } = gather(run, moves)
  const resolution = resolveDay(config.seed, day.market, ready, plans, 'normal', config.days === day.market.day)
  return { config, history: [...history, { ...day, ...resolution, ...(announcement ? { announcement } : {}) }], stands: resolution.results.map(r => r.stand) }
}

// The same morning, stopped at noon. It is never part of the history.
export function openMorning(run: Season, move: Move): Day {
  const { ready, plans, day } = gather(run, [move])
  return { ...day, ...resolveMorning(run.config.seed, day.market, ready, plans) }
}

export function standings(run: Season) {
  return [...run.stands].sort((a, b) => b.cash - a.cash || b.reputation - a.reputation)
}

export function sameMarket(a: Config, b: Config) {
  return a.seed === b.seed && a.days === b.days && a.rivals.join() === b.rivals.join() && a.rules === b.rules
}
