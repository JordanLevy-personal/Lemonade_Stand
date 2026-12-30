// npm run compare:decisions -- [first seed] [market count] [length] [comma-separated policies]
// Paired trials have identical market IDs, crowds and draft rules. The two
// historical controls use perfect knowledge of *past* visitor preferences
// just as the build 6 study did. Other policies only use public information
// and purchased samples, never the actual next weather or future sales.
// Names ending in 4, 5 or 6 play that edition. Their noon calls read the same
// noon panel a player sees. Since edition 5 they can also change the price
// through the day, from what anybody could count on the street. Edition 6 has
// events. `study6` also replays each event day from the same morning, once for
// every way of reading it, and reports what each was worth.
import { strict as assert } from 'node:assert'
import { defaultBalanceConfig as balance } from '../src/game/balance'
import { emptyInventory } from '../src/game/engine'
import { announced, events } from '../src/game/season/events'
import { accounts, dayValue, noonView } from '../src/game/season/insights'
import { fatigue, flavorInfo, priceCeiling, quote, splitBatch, tastePanel } from '../src/game/season/market'
import { createSeason, fitPlan, offersFor, openMorning, playDay, prepareOrder, purchaseCost, rivalOrder, strategies, today } from '../src/game/season/season'
import { ants, coolingFor, gearPrice, roomIn, spoilage, storeOvernight } from '../src/game/season/storage'
import type { Weather } from '../src/game/types'
import { flavors, flexible } from '../src/game/season/types'
import type { Cooling, Equipment, EventKind, Flavor, NoonCall, Perk, Plan, PriceChange } from '../src/game/season/types'
import type { Config, Season } from '../src/game/season/season'

type Policy = {
  old?: boolean
  recipe?: 'review' | 'default'
  drink?: Flavor | 'house'
  price?: number
  cups?: number
  stock?: 'all' | 'sugar' | 'forecast' | 'ahead'
  power?: 'always' | 'select' | 'never'
  gear?: Equipment
  buyDay?: number
  scout?: 'daily' | 'final' | 'busy'
  duel?: boolean
  loadout?: Equipment[]
  firstPick?: boolean
  skipHouse?: boolean
  introductory?: boolean
  rules?: 4 | 5 | 6
  // How far to follow the news. 0 ignores it, 0.5 guesses half the change in
  // the right direction, 1 knows it exactly and 2 overdoes it.
  news?: number
  // Follow it with only one part of the order.
  part?: 'mix' | 'price' | 'cups'
  // Give every news day the answer this one deserves.
  hears?: EventKind
  // The same, for the price when a surprise starts.
  nerve?: number
  study?: true
  // How often a day to look at the street and reconsider the price.
  looks?: number
  // Wait until the pace is this many standard errors off before changing.
  sure?: number
  // The same changes every day, as shares of the crowd and dollars off the opening price.
  habit?: [number, number][]
  // 'read' answers the panel. The others do the same thing every day.
  noon?: 'read' | 'price' | 'more' | 'cut' | 'raise' | 'double'
  flyer?: 'always' | 'busy' | 'quiet' | 'hot'
  follow?: false
  // Pounds of sugar to hold when it is cheap.
  sugar?: number
  rivals?: 0 | 1
}
const classic: Policy = { recipe:'review', drink:'classic', price:0.6, cups:1.5, stock:'all' }
const basic: Policy = { recipe:'review' }
const field: Policy = { price:0.6, cups:1.25 }
const recipes: Policy = { ...field, recipe:'default' }
const insulated: Policy = { ...field, stock:'forecast', gear:'cooler', power:'select' }
const duel: Policy = { ...field, duel:true, price:0.75 }
const levers: Policy = { ...field, rules:4 }
const reader: Policy = { ...levers, noon:'read' }
const busy: Policy = { ...reader, flyer:'busy' }
const learner: Policy = { price:0.4, cups:1, recipe:'default' }
const live: Policy = { ...field, rules:5, noon:'more' }
const ahead: Policy = { ...live, stock:'forecast', power:'select' }
const expert: Policy = { ...ahead, looks:3, flyer:'busy' }
const deaf: Policy = { ...field, rules:6, noon:'more', looks:3 }
const alert: Policy = { ...deaf, news:1, nerve:1 }
const policies: Record<string,Policy> = {
  // Edition 6. Ignore every event, or read them to different degrees.
  same5:{ ...live, looks:3 }, ignore6:deaf, half6:{ ...deaf, news:0.5, nerve:0.5 }, read6:alert, over6:{ ...deaf, news:2, nerve:2 },
  against6:{ ...deaf, news:-0.5, nerve:-0.5 }, newsOnly6:{ ...deaf, news:1 }, nerveOnly6:{ ...deaf, nerve:1 },
  mixOnly6:{ ...deaf, news:1, part:'mix' }, priceOnly6:{ ...deaf, news:1, part:'price' }, cupsOnly6:{ ...deaf, news:1, part:'cups' },
  // One answer for every kind of news.
  allCarnival6:{ ...alert, hears:'carnival' }, allRun6:{ ...alert, hears:'run' }, allFair6:{ ...alert, hears:'fair' }, allWorks6:{ ...alert, hears:'works' },
  // One habit for every day, with and without the news.
  cheap6:{ ...deaf, price:0.3 }, dear6:{ ...deaf, price:0.9 }, big6:{ ...deaf, cups:1.6 }, small6:{ ...deaf, cups:0.9 }, plain6:{ ...deaf, recipe:'default' },
  kit6:{ ...deaf, gear:'tasting' }, kitRead6:{ ...alert, gear:'tasting' },
  solo6:{ ...deaf, rivals:0 }, soloRead6:{ ...alert, rivals:0 }, one6:{ ...deaf, rivals:1 }, oneHalf6:{ ...deaf, news:0.5, nerve:0.5, rivals:1 }, oneRead6:{ ...alert, rivals:1 },
  expertIgnore6:{ ...expert, rules:6, loadout:['pitcher','jars','tasting'] }, expert6:{ ...expert, rules:6, news:1, nerve:1, loadout:['pitcher','jars','tasting'] },
  study6:{ ...alert, study:true }, studyHalf6:{ ...deaf, news:0.5, nerve:0.5, study:true },
  // Edition 5. Never touch the stand, restock at noon, or look up through the day.
  hold5:{ ...field, rules:5 }, more5:live, looks1:{ ...live, looks:1 }, looks2:{ ...live, looks:2 }, looks3:{ ...live, looks:3 },
  looks5:{ ...live, looks:5 }, looks10:{ ...live, looks:10 }, looks20:{ ...live, looks:20 },
  patient5:{ ...live, looks:5, sure:0.5 }, patient10:{ ...live, looks:10, sure:0.5 }, patient20:{ ...live, looks:20, sure:1 },
  startHigh5:{ ...live, habit:[[0,0.2],[0.5,0]] }, startLow5:{ ...live, habit:[[0,-0.2],[0.5,0.1]] },
  cutLate5:{ ...live, habit:[[0.7,-0.3]] }, raiseLate5:{ ...live, habit:[[0.7,0.2]] },
  waves5:{ ...live, habit:[[0.25,-0.2],[0.5,0.2],[0.75,-0.2]] },
  // Cold storage for somebody who stocks to the forecast, then for somebody who often has cups left.
  stock5:ahead, fridge5:{ ...ahead, gear:'fridge' }, freezer5:{ ...ahead, gear:'chest' }, both5:{ ...ahead, loadout:['fridge','chest'] },
  heavy5:{ ...ahead, cups:1.6 }, heavyFridge5:{ ...ahead, cups:1.6, gear:'fridge' }, heavyFreezer5:{ ...ahead, cups:1.6, gear:'chest' },
  heavyBoth5:{ ...ahead, cups:1.6, loadout:['fridge','chest'] },
  // Every lever at once, with and without the cold.
  expert5:{ ...expert, loadout:['pitcher','jars','tasting'] }, expertFridge5:{ ...expert, loadout:['fridge','pitcher','jars','tasting'] },
  expertFreezer5:{ ...expert, loadout:['chest','pitcher','jars','tasting'] },
  expertBoth5:{ ...expert, loadout:['fridge','pitcher','chest','jars','tasting'] },
  flyer5:{ ...live, looks:3, flyer:'busy' }, daily5:{ ...live, looks:3, flyer:'always' },
  duelMore5:{ ...live, rivals:1 }, duelLooks5:{ ...live, looks:3, rivals:1 },
  hold4:levers, read4:reader, price4:{ ...levers, noon:'price' }, more4:{ ...levers, noon:'more' },
  cut4:{ ...levers, noon:'cut' }, raise4:{ ...levers, noon:'raise' }, double4:{ ...levers, noon:'double' },
  small4:{ ...reader, cups:0.75 }, big4:{ ...reader, cups:1.6 },
  flyer4:{ ...reader, flyer:'always' }, busy4:busy, quiet4:{ ...reader, flyer:'quiet' },
  hot4:{ ...reader, flyer:'hot' }, stray4:{ ...busy, follow:false },
  flyerPitcher4:{ ...busy, gear:'pitcher' },
  flyerOnly4:{ ...levers, flyer:'always' }, cutFlyer4:{ ...levers, noon:'cut', flyer:'always' },
  sugar4:{ ...reader, stock:'sugar' }, stock4:{ ...reader, stock:'forecast' },
  hoard4:{ ...reader, stock:'sugar', sugar:100 }, jars4:{ ...reader, stock:'sugar', sugar:100, gear:'jars' },
  jarsOnly4:{ ...reader, stock:'sugar', gear:'jars' },
  fridge4:{ ...reader, stock:'forecast', gear:'fridge', power:'select' },
  chest4:{ ...reader, stock:'forecast', gear:'chest', power:'select' },
  pitcher4:{ ...reader, gear:'pitcher' }, kit4:{ ...reader, gear:'tasting' },
  all4:{ ...busy, stock:'forecast', gear:'fridge', power:'select' },
  allChest4:{ ...busy, stock:'forecast', gear:'chest', power:'select' },
  allGear4:{ ...busy, stock:'forecast', loadout:['pitcher','fridge','jars','tasting'], power:'select' },
  habit4:{ ...levers, noon:'cut', flyer:'always', stock:'all', sugar:100, gear:'jars' },
  cheap4:{ ...reader, price:0 }, dear4:{ ...reader, price:0.9 }, classic4:{ ...reader, drink:'classic' },
  learn:learner, learn4:{ ...learner, rules:4 }, learnRead4:{ ...learner, rules:4, noon:'read' },
  learnBusy4:{ ...learner, rules:4, noon:'read', flyer:'busy' },
  solo:{ ...field, rivals:0 }, soloHold4:{ ...levers, rivals:0 }, soloRead4:{ ...reader, rivals:0 }, soloFlyer4:{ ...reader, flyer:'always', rivals:0 }, soloBusy4:{ ...busy, rivals:0 },
  one:{ ...field, rivals:1 }, oneHold4:{ ...levers, rivals:1 }, oneRead4:{ ...reader, rivals:1 }, oneFlyer4:{ ...reader, flyer:'always', rivals:1 }, oneBusy4:{ ...busy, rivals:1 },
  oneCut4:{ ...levers, noon:'cut', rivals:1 }, oneDaily4:{ ...levers, flyer:'always', rivals:1 },
  oneHabit4:{ ...levers, noon:'cut', flyer:'always', rivals:1 }, oneAll4:{ ...busy, stock:'forecast', loadout:['pitcher','fridge','jars','tasting'], power:'select', rivals:1 },
  oneGear:{ ...field, loadout:['pitcher','tasting','cooler'], stock:'forecast', power:'select', rivals:1 },
  oldClassic:{ ...classic, old:true }, newClassic:classic, oldBasic:{ ...basic, old:true }, newBasic:basic,
  legacyDaily:{ ...classic, stock:undefined }, publicClassic:{ ...classic, recipe:undefined },
  classicDaily:{ ...field, drink:'classic' }, favorite:field, mint:{ ...field, drink:'mint' },
  strawberry:{ ...field, drink:'strawberry' }, signature:{ ...field, drink:'house' },
  firstPick:{ ...field, firstPick:true }, cheap:{ ...field, price:0 }, expensive:{ ...field, price:0.9 },
  alwaysBuyLow:{ ...field, stock:'all' }, sugar:{ ...field, stock:'sugar' },
  ahead:{ ...field, stock:'ahead' }, forecast:{ ...field, stock:'forecast' },
  fridge:insulated, alwaysOn:{ ...insulated, power:'always' }, unplugged:{ ...insulated, power:'never' },
  pitcher:{ ...field, gear:'pitcher' }, kit:{ ...field, gear:'tasting' }, scout:{ ...field, scout:'daily' },
  duel, duelFinal:{ ...duel, scout:'final' }, duelBusy:{ ...duel, scout:'busy' },
  earlyFridge:{ ...insulated, buyDay:1 }, lateFridge:{ ...insulated, buyDay:6 },
  earlyPitcher:{ ...field, gear:'pitcher', buyDay:1 }, latePitcher:{ ...field, gear:'pitcher', buyDay:6 },
  rotateGear:{ ...field, loadout:['pitcher','tasting','cooler'], stock:'forecast', power:'select' },
  pair:{ ...field, loadout:['pitcher','tasting'], stock:'forecast' },
  coldPair:{ ...field, loadout:['pitcher','cooler'], stock:'forecast', power:'select' },
  noPitcher:{ ...field, loadout:['tasting','cooler'], stock:'forecast', power:'select' },
  skipHouse:{ ...field, drink:'classic', skipHouse:true },
  introductory:{ ...field, introductory:true },
  oldSmart:{ ...classic, old:true, stock:'ahead' }, newSmart:{ ...classic, stock:'ahead' },
  defaultMix:recipes, learnWithKit:{ ...recipes, gear:'tasting' },
}

const picks: Perk[] = ['loyalty','special','reserve','local','freezer','press','tour','value']
const round = (n: number) => Math.round(n*100)/100
const mean = (xs: number[]) => xs.reduce((s,x) => s+x,0)/xs.length
const tenth = (n: number) => Math.round(n*10)/10 + 0 // normalize -0 from a sold-out batch
const supplies = ['lemons','sugar','ice'] as const

function order(run: Season, p: Policy) {
  const m = today(run)
  const { days } = run.config
  const me = run.stands[0]
  const profile = balance.weatherProfiles[m.weather]
  const offers = offersFor(run, me)
  const pick = (p.firstPick ? offers[0] : picks.find(k => offers.includes(k) && (!p.skipHouse || k!=='special'))) ?? null
  const perks = pick ? [...me.perks,pick] : me.perks
  const popular = [...flavors].sort((a,b) => m.demand[b]-m.demand[a])
  let flavor = p.drink === 'house' ? (perks.includes('special') ? 'classic' : m.favorite) : p.drink ?? m.favorite
  // Honor the flyer when your guests and its usual fans outnumber the
  // favorite's. Yesterday nobody knew what today's favorite would be.
  const invited = me.invited
  if (invited && p.follow !== false) {
    const each = m.visitors / run.stands.length / 100
    const fans = (f: Flavor) => m.demand[f] * each + (f === invited.flavor ? (invited.low + invited.high) / 2 : 0) - 30 * fatigue(me,f) * each
    if (fans(invited.flavor) > fans(flavor)) flavor = invited.flavor
  }
  let recipe = { ...profile.idealRecipe }
  if (p.recipe === 'default') recipe = { lemons:2, sugar:2, ice:2 }
  if (p.recipe === 'review' && run.history.length) {
    for (const k of ['lemons','sugar'] as const) {
      const gaps = run.history.flatMap(d => d.visits.map(v => v.taste[k] - balance.weatherProfiles[d.market.weather].idealRecipe[k]))
      recipe[k] = tenth(recipe[k] + mean(gaps))
    }
  }
  if (me.tasting) {
    const sample = tastePanel(run.config.seed, m, run.stands.length)
    for (const k of supplies) {
      const value = mean(sample.map(v => v[k]))
      recipe[k] = k === 'ice' ? Math.round(value) : tenth(value)
    }
  }
  const heard = announced(m.event) ? events[p.hears ?? m.event!] : undefined
  const heed = (part: Policy['part']) => heard && (!p.part || p.part === part) ? p.news ?? 0 : 0
  // A sample from this morning already tells you about the mix.
  if (heard && !me.tasting) for (const k of supplies) {
    const value = Math.min(5, Math.max(k === 'ice' ? 0 : 0.1, recipe[k] + heed('mix') * heard.taste[k]))
    recipe[k] = k === 'ice' ? Math.round(value) : tenth(value)
  }
  const share = m.visitors / run.stands.length * (1 + heed('cups') * ((heard?.crowd ?? 1) - 1))
  let volume = m.day === days ? 1 : p.cups ?? 1.25
  const final = m.day === days && (p.scout === 'final' || (p.scout === 'busy' && (m.weather === 'sunny' || m.weather === 'hot')))
  const scout = me.cash > 8 && m.day > 1 ? (final ? 1 : p.scout === 'daily' ? 2 : undefined) : undefined
  if (scout && p.duel) {
    // At closing, leftovers are worthless. Book the one opposing stand and
    // cover 60% of a shortfall in its posted stock, or trim for a bigger batch.
    const { cups } = rivalOrder(run, scout).plan
    volume = Math.max(0.6,Math.min(1.3,tenth(1 + 0.6 * (1 - cups/share))))
  } else if (scout) {
    const rival = rivalOrder(run, scout).plan
    if (rival.cups < share * 0.8) volume += 0.15
    if (rival.flavor === flavor && rival.price <= profile.baseWillingnessToPay + 0.45 && m.demand[popular[1]] > 23) flavor = popular[1]
  }
  const markup = p.introductory && m.day <= 3 ? 0.25 : p.price ?? 0.4
  const price = Math.round((profile.baseWillingnessToPay + flavorInfo[flavor].cost + markup + 0.7 * heed('price') * (heard?.budget ?? 0))*20)/20
  // Cover the middle of the range the counter quotes for your flyers.
  const guests = me.invited ? (me.invited.low + me.invited.high) / 2 : 0
  const cups = Math.min(heard ? Infinity : m.visitors, Math.max(1,Math.round(volume * share + guests)))
  let plan: Plan = { recipe, price, flavor, cups, edition:p.rules ?? (p.old ? 2 : 3) }
  if (scout) plan.scout = scout
  if (p.flyer && m.tomorrow && me.cash > 8 && (p.flyer === 'always' || (p.flyer === 'hot' && m.tomorrow.likely === 'hot') ||
    p.flyer !== 'hot' && (p.flyer === 'busy') === (m.tomorrow.likely === 'hot' || m.tomorrow.likely === 'sunny'))) plan.flyer = m.favorite
  const { edition } = plan
  if (p.gear && m.day === (p.buyDay ?? 3) && me.cash >= gearPrice(p.gear,edition) + 8) plan.equipment = p.gear
  const next = p.loadout?.find(item => !me[item])
  if (m.day >= 3 && m.day < days && next && me.cash >= gearPrice(next,edition) + 8) plan.equipment = next
  let ready = prepareOrder(run,plan,pick)
  if (ready.pitcher && cups > 1) {
    const other = popular.find(f => f !== flavor && !fatigue(ready,f)) ?? popular[1]
    plan.second = { flavor:other, cups:Math.max(1, Math.round(cups*0.3)) }
  }
  plan = fitPlan(ready,m,plan)
  const owned = (['chest','fridge','cooler'] as Cooling[]).filter(key => ready[key])
  const units = flexible(edition) ? owned : owned.slice(0,1)
  const most = (k: 'lemons' | 'ice') => Math.max(...(units.length ? units : ['cooler' as const]).map(unit => roomIn(unit,edition)[k]))
  const chilled = units.some(unit => roomIn(unit,edition).lemons), frozen = units.some(unit => roomIn(unit,edition).ice)
  const extra = emptyInventory()
  if (p.stock && days - m.day >= 2 && m.tomorrow && plan.cups) {
    const nextShare = m.tomorrow.visitors / run.stands.length
    for (const k of supplies) {
      const { min,max } = balance.marketPriceBands[k]
      if ((m.prices[k] - min)/(max-min) >= 1/3) continue
      let target = k !== 'sugar' ? 40 : p.sugar ?? (p.rules ? ants.loose : 40)
      if (p.stock === 'sugar' && k !== 'sugar') continue
      if (p.stock === 'forecast' || p.stock === 'ahead') {
        if (k === 'ice') {
          if (!frozen || p.power === 'never' || m.tomorrow.likely === 'raining') continue
          target = Math.min(most('ice'), Math.round(nextShare * balance.weatherProfiles[m.tomorrow.likely].idealRecipe.ice))
        }
        if (k === 'lemons' && p.stock === 'forecast') {
          // Compare a low shelf price to tomorrow's expected value after
          // spoilage and any lemon discount. Never read tomorrow's market.
          const { odds,likely } = m.tomorrow
          const expected = (Object.keys(odds) as Weather[]).reduce((total,w) => {
            const loss = chilled && p.power !== 'never' ? 0 : spoilage[w]/100
            const press = ready.perks.includes('press') && balance.weatherProfiles[w].idealRecipe.lemons >= 2.5
            return total + odds[w]/100 * (1-loss) * (press ? 0.85 : 1)
          },0)
          if (m.prices.lemons >= expected * (min+max)/2) continue
          target = Math.min(most('lemons') || 40,Math.round(nextShare * balance.weatherProfiles[likely].idealRecipe.lemons))
        }
      }
      extra[k] = Math.max(0,Math.floor(target - Math.max(0, ready.inventory[k] - recipe[k]*plan.cups)))
      while (extra[k] && !quote(ready,m,{ ...plan,extra }).affordable) extra[k]--
    }
    plan.extra = extra
  }
  if (m.tomorrow && p.power !== 'never') {
    const bill = quote(ready,m,plan)
    const left = emptyInventory()
    for (const k of supplies) left[k] = Math.max(0, me.inventory[k] + bill.purchases[k] - Math.min(plan.cups,share)*recipe[k])
    let budget = ready.cash
    const on = units.filter(unit => {
      const room = roomIn(unit,edition)
      const { saved } = storeOvernight(left,room,m.tomorrow!.likely)
      const value = saved.lemons * 0.35 + (m.tomorrow!.likely === 'raining' ? 0 : saved.ice * 0.095)
      if (budget < room.power || !(p.power === 'always' || value > room.power)) return false
      budget -= room.power
      return true
    })
    if (on.length) {
      if (on[0] === 'cooler') plan.chill = true
      else plan.cold = on.length > 1 ? 'both' : on[0]
      ready = prepareOrder(run,plan,pick)
      if (!quote(ready,m,plan).affordable) plan = fitPlan(ready,m,plan)
    }
  }
  if (!plan.cups) plan = splitBatch({ ...plan, extra:undefined },0)
  return {plan,pick}
}

// Decide from what a player could see by noon. The pace of the morning is the
// only guide to the afternoon.
function atNoon(run: Season, move: { plan: Plan; pick: Perk | null }, p: Policy): NoonCall {
  const half = openMorning(run,move)
  const [you] = half.results
  const left = you.quote.available - you.sold
  const { plan } = move
  const change = (step: number): NoonCall => {
    const price = Math.round(Math.max(0.05, plan.price + step) * 20) / 20
    return { kind:'price', price: Math.min(priceCeiling(you) ?? price, price) }
  }
  const make = (cups: number): NoonCall => {
    const best = noonView(half).more.find(b => b.flavor === plan.flavor)!
    const n = Math.min(cups, best.costs.length)
    return n > 0 ? { kind:'more', flavor:plan.flavor, cups:n } : { kind:'hold' }
  }
  if (p.noon === 'cut') return change(-0.2)
  if (p.noon === 'raise') return change(0.2)
  if (p.noon === 'double') return make(Math.max(1, Math.round(plan.cups / 2)))
  const seen = half.visits.length
  const pace = you.sold / seen * half.waiting!
  // A share of a busload, for somebody who heard it was coming.
  const bus = half.market.event === 'bus' ? (p.nerve ?? 0) * 16 / half.results.length : 0
  const need = pace + (left ? 0 : you.soldOut * 0.5) + bus
  const unit = supplies.reduce((n,k) => n + plan.recipe[k] * half.market.prices[k],0) * 1.25 + flavorInfo[plan.flavor].cost
  if (p.noon !== 'price' && need > left * 1.15 + 1 && plan.price - unit > 0.1) return make(Math.round(need - left))
  if (p.noon !== 'more' && !flexible(p.rules)) {
    if (pace < left * 0.75) return change(-0.2)
    if (need > left * 1.15 + 1) return change(0.2)
  }
  return { kind:'hold' }
}

// Look up a few times a day and post a new price from the pace so far. Every
// count here is on the cart or the street. Nobody's budget is.
function watch(run: Season, move: { plan: Plan; pick: Perk | null }, p: Policy) {
  let { plan } = move
  const looks = p.looks ?? 0
  const play = () => playDay(run,{ plan, pick:move.pick }).history.at(-1)!
  const { visits, noon = 0, market, turn } = play()
  // A surprise is part of the count only once it has started.
  const known = (at: number) => turn && at < turn.at ? turn.expected : visits.length
  const step = p.nerve && turn ? Math.round(p.nerve * (market.event === 'bus' ? 0.35 : -0.55) * 20) / 20 : 0
  const answer = (now: number) => {
    if (!step) return
    const price = Math.min(play().results[0].effects.value ? 1.85 : Infinity, Math.max(0.05, round(now + step)))
    if (price !== now) plan = { ...plan, prices:[...plan.prices ?? [],{ at:turn!.at, price, time:turn!.at }] }
    since = turn!.at
  }
  let called = false
  let since = 0
  if (p.habit) {
    const prices = p.habit.map(([share, off]) => ({ at:Math.round(visits.length * share), time:visits.length * share,
      price:Math.min(play().results[0].effects.value ? 1.85 : Infinity, Math.max(0.05, round(plan.price + off))) }))
    plan = { ...plan, prices }
    return { ...move, plan:p.noon ? { ...plan, noon:atNoon(run,{ plan, pick:move.pick },p) } : plan }
  }
  for (let i = 1; i <= looks + 1; i++) {
    const before = i === 1 ? 0 : Math.round(known(0) * (i - 1) / (looks + 1))
    const at = i > looks ? visits.length : Math.round(known(0) * i / (looks + 1))
    if (p.noon && !called && at >= noon) {
      plan = { ...plan, noon:atNoon(run,{ plan, pick:move.pick },p) }
      called = true
    }
    if (turn && turn.at > before && turn.at <= at) answer(plan.prices?.at(-1)?.price ?? plan.price)
    if (i > looks || at >= visits.length) break
    if (at <= since) continue
    const day = play()
    const prices: PriceChange[] = plan.prices ?? []
    const now = prices.at(-1)?.price ?? plan.price
    const sold = (from: number, to: number) => day.visits.slice(from,to).filter(v => v.winner === 0).length
    // Trust the current price once enough people have seen it.
    const seen = at - since
    const rate = (sold(since,at) + sold(0,at) / at * 4) / (seen + 4)
    const cups = plan.cups + (plan.noon?.kind === 'more' ? plan.noon.cups : 0)
    const left = cups - sold(0,at), coming = known(at) - at
    const pace = rate * coming
    const unit = supplies.reduce((n,k) => n + plan.recipe[k] * market.prices[k],0) + flavorInfo[plan.flavor].cost
    // Unsold ingredients are worth keeping until the last night.
    const floor = market.tomorrow ? unit * 0.8 : 0
    let price = now
    if (left <= 0) break
    const doubt = (p.sure ?? 0) * Math.sqrt(rate * (1 - rate) * coming * (1 + coming / (seen + 4)))
    if (pace - doubt > left * 1.15 + 1) price = now + 0.1
    else if (pace + doubt < left * 0.75) price = Math.max(floor,now - 0.1)
    price = Math.round(price * 20) / 20
    if (plan.price <= 1.85 && day.results[0].effects.value) price = Math.min(price,1.85)
    if (price === now) continue
    plan = { ...plan, prices:[...prices,{ at, price, time:at }] }
    since = at
  }
  return { ...move, plan }
}

// The same morning with each way of reading the news, or of answering a
// surprise. Everything before that decision is identical.
function readings(run: Season, p: Policy) {
  const { event, weather } = today(run)
  const worth = (change: Partial<Policy>) => {
    const way = { ...p, ...change }
    const move = order(run,way)
    const day = playDay(run,move.plan.cups ? watch(run,move,way) : move).history.at(-1)!
    return round(dayValue(run,day,day.results[0]))
  }
  const ways: Record<string, Partial<Policy>> = announced(event) ? {
    ignore:{ news:0 }, half:{ news:0.5 }, read:{ news:1 }, over:{ news:1.5 }, double:{ news:2 }, against:{ news:-0.5 },
    mix:{ news:1, part:'mix' }, price:{ news:1, part:'price' }, cups:{ news:1, part:'cups' },
    carnival:{ news:1, hears:'carnival' }, run:{ news:1, hears:'run' }, fair:{ news:1, hears:'fair' }, works:{ news:1, hears:'works' },
  } : { ignore:{ nerve:0 }, half:{ nerve:0.5 }, read:{ nerve:1 }, over:{ nerve:1.5 }, double:{ nerve:2 }, against:{ nerve:-0.5 } }
  return { event, weather, ...Object.fromEntries(Object.entries(ways).map(([name,change]) => [name,worth(change)])) }
}

function game(seed: number, days: Config['days'], p: Policy) {
  let run = createSeason({seed,days,rivals:p.duel ? ['premium'] : p.rivals === 0 ? [] : p.rivals === 1 ? [strategies[seed % 3]] : strategies,
    variant:'draft', ...(p.rules ? { rules:p.rules } : {})})
  const tried = []
  while (run.history.length < days) {
    if (p.study && today(run).event) tried.push(readings(run,p))
    let move = order(run,p)
    if (flexible(p.rules) && move.plan.cups) move = watch(run,move,p)
    else if (p.noon && move.plan.cups) move.plan = { ...move.plan, noon:atNoon(run,move,p) }
    run = playDay(run,move)
  }
  const me = run.stands[0]
  const cash = me.cash
  const best = Math.max(balance.startingMoney, ...run.stands.slice(1).map(s => s.cash))
  const bills = accounts(run)
  assert.equal(round(bills.reduce((n,r) => n+r.profit,0)),round(cash-balance.startingMoney))
  for (let seat=1;seat<run.stands.length;seat++) {
    assert.equal(round(accounts(run,seat).reduce((n,r)=>n+r.profit,0)),round(run.stands[seat].cash-balance.startingMoney))
  }
  const rows = run.history.map(d => d.results[0])
  for (const day of run.history) {
    for (const [seat,r] of day.results.entries()) {
      assert(r.stand.cash >= 0 && r.sold <= r.quote.available)
      assert.equal(r.stand.cash,round(day.starting[seat].cash - purchaseCost(r.plan) - r.quote.spend + r.revenue))
      for (const k of supplies) {
        const left = day.starting[seat].inventory[k] + r.quote.purchases[k] - r.sold * r.plan.recipe[k]
        assert.equal(tenth(r.stand.inventory[k] + (r.overnight?.lost[k] ?? 0)),tenth(left))
      }
      if (r.plan.cups) assert.equal(r.sold+r.soldOut+r.tooPricey+r.lostToRival,day.visits.length)
      if (r.sales) {
        assert.equal(Object.values(r.sales).reduce((n,x) => n+x,0),r.sold)
        for (const b of r.quote.batches ?? []) {
          const sold = day.visits.filter(v => v.winner === seat && v.served === b.flavor).length
          assert.equal(sold,r.sales[b.flavor] ?? 0)
          assert(sold <= b.cups)
        }
      }
    }
  }
  return { ...(p.study ? { tried } : {}), place:1 + run.stands.slice(1).filter(s => s.cash > cash).length, cash, lead:round(cash-best), rep:rows[Math.min(days,10)-1].stand.reputation,
    earlyRep:rows[2].stand.reputation, finalRep:me.reputation,
    reports:rows.filter(r=>r.plan.scout).length, finish:run.history.at(-1)!.market.visitors,
    wins:Number(cash>best), closed:rows.filter(r=>!r.plan.cups).length, nights:rows.filter(r=>coolingFor(r.plan).length).length, changes:mean(rows.map(r=>r.prices?.length ?? 0)),
    held:rows.filter(r=>r.plan.noon?.kind === 'hold').length, priced:rows.filter(r=>r.plan.noon?.kind === 'price').length,
    more:rows.filter(r=>r.plan.noon?.kind === 'more').length, flyers:rows.filter(r=>r.plan.flyer).length,
    guests:mean(run.history.map(d => d.visits.filter(v => v.flyer === 0).length)),
    bites:rows.filter(r=>r.overnight?.lost.sugar).length,
    stocked:rows.filter(r=>r.plan.extra?.lemons).length, bought:rows.filter(r=>r.plan.equipment).length,
    waste:round(bills.reduce((n,r)=>n+(r.spoiled ?? 0)+r.waste,0)) }
}

const start = Number(process.argv[2] ?? 5001)
const count = Number(process.argv[3] ?? 200)
const lengths = (process.argv[4] ? [Number(process.argv[4])] : [7,14,30]) as Config['days'][]
const selected = process.argv[5]?.split(',') ?? Object.keys(policies)
assert(Number.isSafeInteger(start) && start>0 && Number.isSafeInteger(count) && count>0 && start+count-1 <= 0xffffffff)
assert(lengths.every(n=>n===7 || n===14 || n===30),'Choose 7, 14 or 30 days')
for (const days of lengths) {
  for (const name of selected) {
    const p = policies[name]
    assert(p, 'Unknown policy ' + name)
    const rows = Array.from({length:count}, (_,i) => game(start+i,days,p))
    const summary = Object.fromEntries((Object.keys(rows[0]) as (keyof typeof rows[0])[]).filter(key => key !== 'tried')
      .map(key => [key, key === 'wins' ? rows.reduce((s,v)=>s+v.wins,0) : round(mean(rows.map(v=>v[key] as number)))]))
    console.log(JSON.stringify({ start,count,days,name,...summary,rows }))
  }
}
