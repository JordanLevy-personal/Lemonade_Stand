import type { DailyPlan, Inventory, Recipe, Weather } from '../types'

export const flavors = ['classic', 'strawberry', 'mint'] as const
export type Flavor = (typeof flavors)[number]
export const perks = ['press', 'freezer', 'local', 'special', 'tour', 'value', 'reserve', 'loyalty'] as const
export type Perk = (typeof perks)[number]
export type Variant = 'classic' | 'draft' | 'invest'
export type Strategy = 'bargain' | 'premium' | 'seasonal'
export type Equipment = 'cooler' | 'pitcher' | 'tasting'
export const sellers = ['Lou', 'Pip', 'Bea', 'Sol'] as const
export type Seller = (typeof sellers)[number]
export interface Forecast {
  likely: Weather
  odds: Record<Weather, number>
  visitors: number
}
export interface Announcement {
  seat: number
  kind: 'sale' | 'batch' | 'flavor'
  message: string
}

export interface Market {
  day: number
  weather: Weather
  prices: Inventory
  visitors: number
  headline: string
  favorite: Flavor
  // Public estimate of how many out of 100 prefer each drink.
  demand: Record<Flavor, number>
  tomorrow?: Forecast
}
export interface Stand {
  name: string
  // Who stands behind the cart. Solo stands use their name.
  seller?: Seller
  cash: number
  reputation: number
  inventory: Inventory
  perks: Perk[]
  tasting?: boolean
  pitcher?: boolean
  cooler?: boolean
  streaks?: Partial<Record<Flavor, number>>
  lastFlavor?: Flavor
  // Prior buyers and purchase counts, per persistent customer.
  regulars: Record<string, number>
}
export interface Plan extends Omit<DailyPlan, 'purchases'> {
  flavor: Flavor
  cups: number
  extra?: Inventory
  edition?: 2 | 3
  // Press and freezer were shop purchases only on edition 2 orders.
  equipment?: 'press' | 'freezer' | Equipment
  scout?: number
  chill?: boolean
  // The second pitcher reserves a portion of the total, not extra cups.
  second?: { flavor: Flavor; cups: number }
}
export interface Batch {
  flavor: Flavor
  cups: number
  unitCost: number
  flavorCost: number
  fatigue: number
  active: Perk[]
}
export interface Overnight {
  weather: Weather
  percent: number
  left: Inventory
  saved: Inventory
  lost: Inventory
  power: number
}
export interface Quote {
  purchases: Inventory
  spend: number
  available: number
  unitCost: number
  flavorCost: number
  affordable: boolean
  active: Perk[]
  batches?: Batch[]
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
  sales?: Partial<Record<Flavor, number>>
  overnight?: Overnight
}
export interface Visit {
  id: string
  preferred: Flavor
  budget: number
  taste: Recipe
  winner: number | null
  served?: Flavor
  satisfaction: number
  outOfStock: number[]
}
export interface Resolution {
  visits: Visit[]
  results: DayResult[]
}
