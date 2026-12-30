import { defaultBalanceConfig } from '../balance'
import { customerCountForWeather, emptyInventory } from '../engine'
import { crowdOf, turnout } from './events'
import { fatigue, flavorInfo, levered, quote, randomStream, tastePanel } from './market'
import type { Season } from './season'
import { ants, gearPrice, roomIn, storeOvernight } from './storage'
import { flavors } from './types'
import type { Announcement, DayResult, Flavor, Market, Perk, Plan, Stand, Strategy } from './types'

export const rivalInfo: Record<Strategy, { name: string; description: string }> = {
  bargain: { name: 'Pip', description: 'Big batches, low prices and a soft spot for Classic.' },
  premium: { name: 'Bea', description: 'Full-strength drinks, usually strawberry or mint, at a premium.' },
  seasonal: { name: 'Sol', description: 'Chases trends, especially the crowd’s favorite.' },
}

// Each stand adjusts the usual recipe, per-stand traffic estimate and price
// for the weather. Perk lists exclude upgrades the stand wouldn't trigger.
interface Style {
  lighterBy: number
  share: number
  markup: number
  priorities: Perk[]
  paidPicks: Perk[]
}

const styles: Record<Strategy, Style> = {
  bargain: {
    lighterBy: 0.5, share: 1.1, markup: -0.1,
    priorities: ['value', 'local', 'special', 'press', 'freezer', 'loyalty'],
    paidPicks: ['special'],
  },
  premium: {
    lighterBy: 0, share: 0.9, markup: 0.4,
    priorities: ['reserve', 'special', 'loyalty', 'press', 'freezer', 'tour'],
    paidPicks: ['reserve'],
  },
  seasonal: {
    lighterBy: 0.2, share: 1, markup: 0.15,
    priorities: ['tour', 'loyalty', 'freezer', 'press', 'special', 'local', 'reserve'],
    paidPicks: ['tour', 'loyalty'],
  },
}

function pickFlavor(strategy: Strategy, stand: Stand, market: Market): Flavor {
  if (strategy === 'bargain') return 'classic'
  if (strategy === 'seasonal') return market.favorite

  // Bea keeps her signature drink when the outlook is close.
  const stickiness = stand.perks.includes('special') ? 20 : 5
  const forecast = (flavor: Flavor) => market.demand[flavor] + (stand.lastFlavor === flavor ? stickiness : 0)
  return forecast('mint') > forecast('strawberry') ? 'mint' : 'strawberry'
}

// Only last night's public-facing receipt informs the next order. A sellout
// with no one waiting is different from turning customers away.
function adjust(previous?: DayResult): { price: number; volume: number } {
  if (!previous || !previous.plan.cups) return { price: 0, volume: 1 }
  const { sold, soldOut, tooPricey, lostToRival } = previous
  const visitors = sold + soldOut + tooPricey + lostToRival
  if (soldOut > 0) return { price: 0.10, volume: 1.2 }
  if (tooPricey > visitors / 3) return { price: -0.15, volume: 0.85 }
  if (sold < previous.plan.cups * 0.7) return { price: -0.05, volume: 0.8 }
  return { price: 0, volume: 1 }
}

interface Adjustment {
  flavor?: Flavor
  price?: number
  volume?: number
}

export function rivalPlan(strategy: Strategy, stand: Stand, market: Market, previous?: DayResult, adjustment: Adjustment = {}): Plan {
  const { idealRecipe, baseWillingnessToPay } = defaultBalanceConfig.weatherProfiles[market.weather]
  const response = adjust(previous)
  const flavor = adjustment.flavor ?? pickFlavor(strategy, stand, market)
  const { lighterBy, share, markup } = styles[strategy]
  // Everybody hears the same news, and each acts on one part of it. Pip
  // changes the batch, Bea the mix and Sol the price.
  const news = crowdOf(market)
  const mixed = (key: keyof typeof idealRecipe, less = 0) =>
    Math.round((idealRecipe[key] - less + (strategy === 'premium' ? news.taste[key] : 0)) * 10) / 10
  const recipe = { lemons: mixed('lemons', lighterBy), sugar: mixed('sugar', lighterBy), ice: Math.min(5, mixed('ice')) }
  const traffic = customerCountForWeather(market.weather, 1) * (strategy === 'bargain' ? news.crowd : 1)
  const target = Math.min(turnout(market), Math.round(traffic * share * response.volume * (adjustment.volume ?? 1)))
  let price = baseWillingnessToPay + flavorInfo[flavor].cost + markup + response.price + (adjustment.price ?? 0) +
    (strategy === 'seasonal' ? 0.7 * news.budget : 0)
  if (strategy === 'premium' && stand.perks.includes('reserve')) price = Math.max(price, 2.4)

  const plan = { recipe, flavor, cups: target, price: Math.round(price * 20) / 20 }
  // Raising the price can remove a sugar discount. Requote before choosing
  // the batch size so the final order is funded at the posted price.
  for (;;) {
    const bill = quote(stand, market, plan)
    const floor = (Math.ceil(Math.round(bill.unitCost * 100) / 5) + 1) / 20
    if (plan.price >= floor) break
    plan.price = floor
  }
  while (plan.cups > 0) {
    if (quote(stand, market, plan).affordable) return plan
    plan.cups--
  }

  // Drop toppings first, then stretch the pantry for one last Classic.
  const stock = stand.inventory
  for (const strength of [1, 0.75, 0.5, 0]) {
    const portion = (key: 'lemons' | 'sugar') =>
      Math.min(recipe[key], Math.max(0.1, stock[key], Math.round(recipe[key] * strength * 10) / 10))
    const fallback: Plan = {
      flavor: 'classic',
      recipe: {
        lemons: portion('lemons'),
        sugar: portion('sugar'),
        ice: Math.min(recipe.ice, Math.max(Math.floor(stock.ice), Math.round(recipe.ice * strength))),
      },
      price: Math.max(0.05, Math.round(baseWillingnessToPay * strength ** 2 * 20) / 20),
      cups: 1,
    }
    if (quote(stand, market, fallback).affordable) return fallback
  }
  return plan
}

// Rivals make commitments from the previous receipt. Neither a draft order
// nor paying to scout can change the plan that gets delivered.
export function rivalIntent(seed: number, seat: number, strategy: Strategy, stand: Stand,
  market: Market, prior: DayResult[] = [], announce = false, edition: Plan['edition'] = 3,
  typical: DayResult | undefined = prior[seat]): { plan: Plan; move?: Announcement } {
  const draw = randomStream(seed, market.day, 0x21fa914c + seat)
  const usual = pickFlavor(strategy, stand, market)
  const alternatives = flavors.filter(f => f !== usual).sort((a,b) => market.demand[b] - market.demand[a])
  const change = draw() < 0.16 || fatigue(stand, usual) > 0
  const flavor = change ? alternatives[0] : usual
  // On the last morning, unspent stock has no tomorrow. Some stands risk
  // a volume sale or a small premium batch. The announced move still applies
  // to the day's funded order. Only scouting reveals both numbers in advance.
  const style = !market.tomorrow && prior.length ? draw() : 0.5
  const limited = style < 0.15, bulk = style > 0.85
  const make = ({ flavor: drink = flavor, price = 0, volume = 1 }: Adjustment) => ({
    ...rivalPlan(strategy, stand, market, typical, {
      flavor:drink, price:price + (limited ? 0.2 : bulk ? -0.15 : 0),
      volume:volume * (limited ? 0.55 : bulk ? 1.35 : 1),
    }),
    edition,
  })
  const plan = make({})
  const you = prior[0]
  if (!announce || !you || !plan.cups) return { plan }
  const name = stand.name
  const move = (kind: Announcement['kind'], message: string, order: Plan) =>
    ({ plan: order, move: { seat, kind, message } })
  if (you.soldOut || !you.plan.cups) {
    const bigger = make({ volume: 1.35 })
    if (bigger.cups > plan.cups) return move('batch',
      (you.soldOut ? 'You turned customers away. ' : 'You took a day off. ') + name + ' is stocking extra cups.', bigger)
  }
  if (you.sold > prior[seat].sold && you.plan.flavor !== flavor) {
    const copy = make({ flavor: you.plan.flavor })
    if (copy.cups && copy.flavor === you.plan.flavor) return move('flavor',
      name + ' saw your sales and is putting ' + flavorInfo[copy.flavor].name + ' on the menu.', copy)
  }
  const sale = make({ price: -0.2 })
  if (sale.cups && sale.price < plan.price) {
    const lead = you.sold && you.plan.price < prior[seat].plan.price ? 'You undercut ' + name + '. ' : ''
    const discount = Math.round((plan.price - sale.price) * 100)
    return move('sale', lead + name + ' is offering ' + discount + '¢ off the usual price for this weather.', sale)
  }
  const feature = make({ flavor: flavor === market.favorite ? alternatives.find(f => f !== flavor) : market.favorite })
  if (feature.cups && feature.flavor !== plan.flavor) return move('flavor',
    name + ' is featuring ' + flavorInfo[feature.flavor].name + '.', feature)
  const more = make({ volume: 1.25 })
  if (more.cups > plan.cups) return move('batch', name + ' is stocking extra cups.', more)
  return { plan }
}

export function choosePerk(
  strategy: Strategy,
  stand: Stand,
  market: Market,
  offers: Perk[],
  cost: number,
): Perk | null {
  if (cost > stand.cash) return null
  const style = styles[strategy]
  const available = (id: Perk) => offers.includes(id) && !stand.perks.includes(id)
  if (cost === 0) return style.priorities.find(available) ?? null

  // Take supply perks when today's mix can use them immediately. Otherwise save
  // the money for a perk that suits the stand's usual drink or customers.
  const { idealRecipe } = defaultBalanceConfig.weatherProfiles[market.weather]
  const paid = [...style.paidPicks]
  if (idealRecipe.ice >= 3) paid.unshift('freezer')
  if (idealRecipe.lemons - style.lighterBy >= 2.5) paid.unshift('press')
  const perk = paid.find(available)
  if (!perk) return null

  // Do not spend the day's working capital on a perk. The new perk's
  // discount, if any, is already applied when checking the remaining budget.
  const upgraded = { ...stand, cash: Math.round((stand.cash - cost) * 100) / 100, perks: [...stand.perks, perk] }
  const plan = rivalPlan(strategy, upgraded, market)
  return plan.cups >= Math.ceil(customerCountForWeather(market.weather, 1) / 3) ? perk : null
}

// Fund the announced price, lead and batch first. Rivals only invest spare
// cash. They have the same stock limits, paid samples and forecast as you.
export function rivalSupplies(run: Season, seat: number, start: Stand, market: Market, intent: Plan): Plan {
  if (!intent.cups || run.config.variant === 'classic' || market.day < 3) return intent
  const { seed, rivals, days } = run.config
  const strategy = rivals[seat-1]
  const left = days - market.day
  const plan = { ...intent }
  const stand = { ...start }
  const bill = () => quote(stand,market,plan)
  const { edition } = intent
  const unit = levered(intent) ? 'fridge' : 'cooler'

  // Give the first purchase six mornings to pay off. On month-long runs
  // Bea and Sol can branch out after their third draft.
  const expand = market.day >= 10 && left >= 10
  const item = strategy === 'bargain' ? unit :
    strategy === 'premium' ? (expand && start.tasting ? 'pitcher' : 'tasting') :
      (expand && start.pitcher ? 'tasting' : 'pitcher')
  const price = gearPrice(item, edition)
  if (!start[item] && left >= 6 && start.cash >= bill().spend + price + 3) {
    plan.equipment = item
    stand.cash = Math.round((start.cash - price)*100)/100
    stand[item] = true
  }
  if (start.tasting) {
    const panel = tastePanel(seed,market,run.stands.length)
    const average = (key:'sugar'|'lemons') => Math.round(10*panel.reduce((n,t) => n+t[key],0)/panel.length)/10
    plan.recipe = { ...intent.recipe,lemons:average('lemons'),sugar:average('sugar') }
    if (!bill().affordable) plan.recipe = intent.recipe
  }
  if (stand.pitcher && plan.cups >= 3) {
    const appeal = (f:Flavor) => market.demand[f] - 100*fatigue(stand,f)
    const flavor = flavors.filter(f => f !== plan.flavor).sort((a,b) => appeal(b)-appeal(a))[0]
    plan.second = { flavor,cups:Math.round(plan.cups*0.3) }
    if (!bill().affordable) delete plan.second
  }
  if (left >= 2 && start.cash >= 30) {
    const extra = emptyInventory()
    for (const k of ['sugar','lemons'] as const) {
      const { min,max } = defaultBalanceConfig.marketPriceBands[k]
      const threshold = k === 'sugar' ? 1/3 : stand[unit] ? 0.30 : 0.15
      if ((market.prices[k]-min)/(max-min) >= threshold) continue
      const batch = plan.cups * plan.recipe[k]
      extra[k] = Math.max(0,Math.floor(Math.min(k === 'sugar' && levered(intent) ? ants.loose : 40,batch) - Math.max(0,stand.inventory[k]-batch)))
      plan.extra = extra
      if (bill().spend + 2 > stand.cash) extra[k] = 0
    }
    if (!extra.sugar && !extra.lemons) delete plan.extra
  }
  const room = roomIn(unit, edition)
  const { power } = room
  if (stand[unit] && market.tomorrow && stand.cash >= bill().spend + power) {
    const yesterday = run.history.at(-1)?.results[seat]
    const fraction = yesterday?.plan.cups ? yesterday.sold / yesterday.plan.cups : 1
    const unsold = emptyInventory()
    const bought = bill().purchases
    for (const k of ['lemons','ice'] as const) {
      unsold[k] = Math.max(0, stand.inventory[k]+bought[k]-plan.recipe[k]*Math.round(plan.cups*fraction))
    }
    const { saved } = storeOvernight(unsold,room,market.tomorrow.likely)
    if (saved.lemons*0.35 + saved.ice*0.095 > power) {
      if (unit === 'fridge') plan.cold = unit
      else plan.chill = true
    }
  }
  return plan
}
