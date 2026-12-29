import { defaultBalanceConfig } from '../balance'
import { customerCountForWeather } from '../engine'
import { flavorInfo, quote } from './market'
import type { DayResult, Flavor, Market, Perk, Plan, Stand, Strategy } from './types'

export const rivalInfo: Record<Strategy, { name: string; description: string }> = {
  bargain: { name: 'Pip', description: 'Sells classic lemonade in big batches at low prices.' },
  premium: { name: 'Bea', description: 'Charges extra for a full-strength fruit or mint mix.' },
  seasonal: { name: 'Sol', description: 'Follows the crowd’s favorite flavor each morning.' },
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

export function rivalPlan(strategy: Strategy, stand: Stand, market: Market, previous?: DayResult): Plan {
  const { idealRecipe, baseWillingnessToPay } = defaultBalanceConfig.weatherProfiles[market.weather]
  const response = adjust(previous)
  const flavor = pickFlavor(strategy, stand, market)
  const { lighterBy, share, markup } = styles[strategy]
  const recipe = {
    lemons: idealRecipe.lemons - lighterBy,
    sugar: idealRecipe.sugar - lighterBy,
    ice: idealRecipe.ice,
  }
  const traffic = customerCountForWeather(market.weather, 1)
  const target = Math.min(market.visitors, Math.round(traffic * share * response.volume))
  let price = baseWillingnessToPay + flavorInfo[flavor].cost + markup + response.price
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

  // Buy equipment when today's mix can use it immediately. Otherwise save
  // the money for a perk that suits the stand's usual drink or customers.
  const { idealRecipe } = defaultBalanceConfig.weatherProfiles[market.weather]
  const paid = [...style.paidPicks]
  if (idealRecipe.ice >= 3) paid.unshift('freezer')
  if (idealRecipe.lemons - style.lighterBy >= 2.5) paid.unshift('press')
  const perk = paid.find(available)
  if (!perk) return null

  // Do not spend the day's working capital on equipment. The new perk's
  // discount, if any, is already applied when checking the remaining budget.
  const upgraded = { ...stand, cash: Math.round((stand.cash - cost) * 100) / 100, perks: [...stand.perks, perk] }
  const plan = rivalPlan(strategy, upgraded, market)
  return plan.cups >= Math.ceil(customerCountForWeather(market.weather, 1) / 3) ? perk : null
}
