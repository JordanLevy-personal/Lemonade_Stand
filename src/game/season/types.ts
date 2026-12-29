import type { DailyPlan, Inventory, Recipe, Weather } from '../types'

export const flavors = ['classic', 'strawberry', 'mint'] as const
export type Flavor = (typeof flavors)[number]
export const perks = ['press', 'freezer', 'local', 'special', 'tour', 'value', 'reserve', 'loyalty'] as const
export type Perk = (typeof perks)[number]
export type Variant = 'classic' | 'draft' | 'invest'
export type Strategy = 'bargain' | 'premium' | 'seasonal'

export interface Market {
  day: number
  weather: Weather
  prices: Inventory
  visitors: number
  headline: string
  favorite: Flavor
  // Public estimate of how many out of 100 prefer each drink.
  demand: Record<Flavor, number>
}
export interface Stand {
  name: string
  cash: number
  reputation: number
  inventory: Inventory
  perks: Perk[]
  tasting?: boolean
  lastFlavor?: Flavor
  // Prior buyers and purchase counts, per persistent customer.
  regulars: Record<string, number>
}
export interface Plan extends Omit<DailyPlan, 'purchases'> {
  flavor: Flavor
  cups: number
  extra?: Inventory
  edition?: 2
  equipment?: 'press' | 'freezer' | 'tasting'
  scout?: number
}
export interface Quote {
  purchases: Inventory
  spend: number
  available: number
  unitCost: number
  flavorCost: number
  affordable: boolean
  active: Perk[]
}
export interface DayResult {
  plan: Plan
  quote: Quote
  sold: number
  revenue: number
  satisfaction: number
  returning: number
  soldOut: number
  tooPricey: number
  lostToRival: number
  // Benefits that actually applied and how many cups/visits were affected.
  combos?: Record<string, number>
  effects: Partial<Record<Perk, number>>
  stand: Stand
}
export interface Visit {
  id: string
  preferred: Flavor
  budget: number
  taste: Recipe
  winner: number | null
  satisfaction: number
  outOfStock: number[]
}
export interface Resolution {
  visits: Visit[]
  results: DayResult[]
}
