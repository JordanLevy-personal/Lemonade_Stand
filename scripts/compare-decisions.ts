// npm run compare:decisions -- [first seed] [market count] [length] [comma-separated policies]
// Paired trials have identical market IDs, crowds and draft rules. The two
// historical controls use perfect knowledge of *past* visitor preferences
// just as the build 6 study did. Other policies only use public information
// and purchased samples, never the actual next weather or future sales.
// Names ending in 4 play the edition 4 rules. Their noon calls read the same
// noon panel a player sees.
import { strict as assert } from 'node:assert'
import { defaultBalanceConfig as balance } from '../src/game/balance'
import { emptyInventory } from '../src/game/engine'
import { accounts, noonView } from '../src/game/season/insights'
import { fatigue, flavorInfo, quote, splitBatch, tastePanel } from '../src/game/season/market'
import { createSeason, fitPlan, offersFor, openMorning, playDay, prepareOrder, prices, purchaseCost, rivalOrder, strategies, today } from '../src/game/season/season'
import { ants, cooling, spoilage, storeOvernight } from '../src/game/season/storage'
import type { Weather } from '../src/game/types'
import { flavors } from '../src/game/season/types'
import type { Cooling, Equipment, Flavor, NoonCall, Perk, Plan } from '../src/game/season/types'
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
  rules?: 4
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
const policies: Record<string,Policy> = {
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
  const share = m.visitors / run.stands.length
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
  const price = Math.round((profile.baseWillingnessToPay + flavorInfo[flavor].cost + markup)*20)/20
  // Cover the middle of the range the counter quotes for your flyers.
  const guests = me.invited ? (me.invited.low + me.invited.high) / 2 : 0
  const cups = Math.min(m.visitors, Math.max(1,Math.round(volume * share + guests)))
  let plan: Plan = { recipe, price, flavor, cups, edition:p.rules ?? (p.old ? 2 : 3) }
  if (scout) plan.scout = scout
  if (p.flyer && m.tomorrow && me.cash > 8 && (p.flyer === 'always' || (p.flyer === 'hot' && m.tomorrow.likely === 'hot') ||
    p.flyer !== 'hot' && (p.flyer === 'busy') === (m.tomorrow.likely === 'hot' || m.tomorrow.likely === 'sunny'))) plan.flyer = m.favorite
  if (p.gear && m.day === (p.buyDay ?? 3) && me.cash >= prices[p.gear] + 8) plan.equipment = p.gear
  const next = p.loadout?.find(item => !me[item])
  if (m.day >= 3 && m.day < days && next && me.cash >= prices[next] + 8) plan.equipment = next
  let ready = prepareOrder(run,plan,pick)
  if (ready.pitcher && cups > 1) {
    const other = popular.find(f => f !== flavor && !fatigue(ready,f)) ?? popular[1]
    plan.second = { flavor:other, cups:Math.max(1, Math.round(cups*0.3)) }
  }
  plan = fitPlan(ready,m,plan)
  const unit = (['chest','fridge','cooler'] as Cooling[]).find(key => ready[key])
  const room = cooling[unit ?? 'cooler']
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
          if (!unit || !room.ice || p.power === 'never' || m.tomorrow.likely === 'raining') continue
          target = Math.min(room.ice, Math.round(nextShare * balance.weatherProfiles[m.tomorrow.likely].idealRecipe.ice))
        }
        if (k === 'lemons' && p.stock === 'forecast') {
          // Compare a low shelf price to tomorrow's expected value after
          // spoilage and any lemon discount. Never read tomorrow's market.
          const { odds,likely } = m.tomorrow
          const expected = (Object.keys(odds) as Weather[]).reduce((total,w) => {
            const loss = unit && p.power !== 'never' ? 0 : spoilage[w]/100
            const press = ready.perks.includes('press') && balance.weatherProfiles[w].idealRecipe.lemons >= 2.5
            return total + odds[w]/100 * (1-loss) * (press ? 0.85 : 1)
          },0)
          if (m.prices.lemons >= expected * (min+max)/2) continue
          target = Math.min(room.lemons,Math.round(nextShare * balance.weatherProfiles[likely].idealRecipe.lemons))
        }
      }
      extra[k] = Math.max(0,Math.floor(target - Math.max(0, ready.inventory[k] - recipe[k]*plan.cups)))
      while (extra[k] && !quote(ready,m,{ ...plan,extra }).affordable) extra[k]--
    }
    plan.extra = extra
  }
  if (unit && m.tomorrow && p.power !== 'never' && ready.cash >= room.power) {
    const bill = quote(ready,m,plan)
    const left = emptyInventory()
    for (const k of supplies) left[k] = Math.max(0, me.inventory[k] + bill.purchases[k] - Math.min(plan.cups,share)*recipe[k])
    const { saved } = storeOvernight(left,unit,m.tomorrow.likely)
    const value = saved.lemons * 0.35 + (m.tomorrow.likely === 'raining' ? 0 : saved.ice * 0.095)
    if (p.power === 'always' || value > room.power) {
      if (unit === 'cooler') plan.chill = true
      else plan.cold = unit
      ready = prepareOrder(run,plan,pick)
      if (!quote(ready,m,plan).affordable) plan = fitPlan(ready,m,plan)
    }
  }
  if (!plan.cups) plan = splitBatch({ ...plan, extra:undefined },0)
  return {plan,pick}
}

// Decide from the noon panel alone. The pace of the morning is the only
// guide to the afternoon, as it is for a player.
function atNoon(run: Season, move: { plan: Plan; pick: Perk | null }, p: Policy): NoonCall {
  const half = openMorning(run,move)
  const view = noonView(half)
  const you = view.stands[0]
  const { plan } = move
  const change = (step: number): NoonCall => {
    const price = Math.round(Math.max(0.05, plan.price + step) * 20) / 20
    return { kind:'price', price: Math.min(view.ceiling ?? price, price) }
  }
  const make = (cups: number): NoonCall => {
    const best = view.more.find(b => b.flavor === plan.flavor)!
    const n = Math.min(cups, best.costs.length)
    return n > 0 ? { kind:'more', flavor:plan.flavor, cups:n } : { kind:'hold' }
  }
  if (p.noon === 'cut') return change(-0.2)
  if (p.noon === 'raise') return change(0.2)
  if (p.noon === 'double') return make(Math.max(1, Math.round(plan.cups / 2)))
  const seen = half.visits.length
  const pace = you.sold / seen * view.waiting
  const need = pace + (you.left ? 0 : half.results[0].soldOut * 0.5)
  const unit = supplies.reduce((n,k) => n + plan.recipe[k] * half.market.prices[k],0) * 1.25 + flavorInfo[plan.flavor].cost
  if (p.noon !== 'price' && need > you.left * 1.15 + 1 && plan.price - unit > 0.1) return make(Math.round(need - you.left))
  if (p.noon !== 'more') {
    if (pace < you.left * 0.75) return change(-0.2)
    if (need > you.left * 1.15 + 1) return change(0.2)
  }
  return { kind:'hold' }
}

function game(seed: number, days: Config['days'], p: Policy) {
  let run = createSeason({seed,days,rivals:p.duel ? ['premium'] : p.rivals === 0 ? [] : p.rivals === 1 ? [strategies[seed % 3]] : strategies,
    variant:'draft', ...(p.rules ? { rules:p.rules } : {})})
  while (run.history.length < days) {
    const move = order(run,p)
    if (p.noon && move.plan.cups) move.plan = { ...move.plan, noon:atNoon(run,move,p) }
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
  return { cash, lead:round(cash-best), rep:rows[Math.min(days,10)-1].stand.reputation,
    earlyRep:rows[2].stand.reputation, finalRep:me.reputation,
    reports:rows.filter(r=>r.plan.scout).length, finish:run.history.at(-1)!.market.visitors,
    wins:Number(cash>best), closed:rows.filter(r=>!r.plan.cups).length, nights:rows.filter(r=>r.plan.chill || r.plan.cold).length,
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
    const summary = Object.fromEntries((Object.keys(rows[0]) as (keyof typeof rows[0])[])
      .map(key => [key, key === 'wins' ? rows.reduce((s,v)=>s+v.wins,0) : round(mean(rows.map(v=>v[key])))]))
    console.log(JSON.stringify({ start,count,days,name,...summary,rows }))
  }
}
