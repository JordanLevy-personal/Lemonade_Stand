import { emptyInventory } from '../engine'
import type { Inventory, Weather } from '../types'
import type { Overnight } from './types'

export const storage = { lemons: 40, ice: 12, power: 0.75 }
export const prices = { press: 12, freezer: 6, tasting: 4, scout: 1, cooler: 6, pitcher: 7 }
export const spoilage = { raining: 10, cloudy: 15, sunny: 20, hot: 25 }
const tenth = (n: number) => Math.round(n * 10) / 10

// Age raw stock once per night, including on closed days. The small ice tray
// and the lemon drawer are separate. There is no overnight charge at checkout
// on the final day because the remaining inventory is written off instead.
export function storeOvernight(left: Inventory, powered: boolean, weather: Weather): Overnight & { kept: Inventory } {
  const saved = emptyInventory()
  const lost = emptyInventory()
  const percent = spoilage[weather]
  const warm = (n: number) => n > 0 ? Math.max(0.1, tenth(n * percent / 100)) : 0
  lost.lemons = warm(Math.max(0, left.lemons - (powered ? storage.lemons : 0)))
  lost.ice = Math.max(0, left.ice - (powered ? storage.ice : 0))
  saved.lemons = tenth(warm(left.lemons) - lost.lemons)
  saved.ice = left.ice - lost.ice
  const kept = { lemons: tenth(left.lemons - lost.lemons), sugar: left.sugar, ice: saved.ice }
  return { weather, percent, left, saved, lost, kept, power: powered ? storage.power : 0 }
}
