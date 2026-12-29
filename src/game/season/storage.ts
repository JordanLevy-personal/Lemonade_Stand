import { emptyInventory } from '../engine'
import type { Inventory, Weather } from '../types'
import type { Cooling, Overnight, Plan } from './types'

export const cooling: Record<Cooling, { lemons: number; ice: number; power: number }> = {
  cooler: { lemons: 40, ice: 12, power: 0.75 },
  fridge: { lemons: 40, ice: 0, power: 0.4 },
  chest: { lemons: 100, ice: 100, power: 0.75 },
}
export const storage = cooling.cooler
export const prices = { press: 12, freezer: 6, tasting: 4, scout: 1, cooler: 6, pitcher: 7, fridge: 4, chest: 8, jars: 3, flyer: 4 }
export const spoilage = { raining: 10, cloudy: 15, sunny: 20, hot: 25 }
export const ants = { loose: 20, jarred: 100, share: 0.5, chance: { raining: 5, cloudy: 15, sunny: 25, hot: 40 } }
const tenth = (n: number) => Math.round(n * 10) / 10

export function coolingFor(plan: Plan): Cooling | undefined {
  return plan.cold ?? (plan.chill ? 'cooler' : undefined)
}

// What ants could take tonight. They come for loose sugar, in warm weather
// more than cool. The weather is today's, so the odds are known at checkout.
export function antRisk(sugar: number, jars: boolean, weather: Weather) {
  const safe = ants.loose + (jars ? ants.jarred : 0)
  return { safe, loss: tenth(Math.max(0, sugar - safe) * ants.share), chance: ants.chance[weather] }
}

// Age raw stock once per night, including on closed days. The small ice tray
// and the lemon drawer are separate. There is no overnight charge at checkout
// on the final day because the remaining inventory is written off instead.
export function storeOvernight(left: Inventory, unit: Cooling | undefined, weather: Weather): Overnight & { kept: Inventory } {
  const saved = emptyInventory()
  const lost = emptyInventory()
  const percent = spoilage[weather]
  const room = unit ? cooling[unit] : { lemons: 0, ice: 0, power: 0 }
  const warm = (n: number) => n > 0 ? Math.max(0.1, tenth(n * percent / 100)) : 0
  lost.lemons = warm(Math.max(0, left.lemons - room.lemons))
  lost.ice = Math.max(0, left.ice - room.ice)
  saved.lemons = tenth(warm(left.lemons) - lost.lemons)
  saved.ice = left.ice - lost.ice
  const kept = { lemons: tenth(left.lemons - lost.lemons), sugar: left.sugar, ice: saved.ice }
  return { weather, percent, left, saved, lost, kept, power: room.power }
}
