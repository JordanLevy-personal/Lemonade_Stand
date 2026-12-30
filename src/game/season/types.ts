import type { DailyPlan, Inventory, Recipe, Weather } from '../types'

export const flavors = ['classic', 'strawberry', 'mint'] as const
export type Flavor = (typeof flavors)[number]
export const perks = ['press', 'freezer', 'local', 'special', 'tour', 'value', 'reserve', 'loyalty'] as const
export type Perk = (typeof perks)[number]
export type Variant = 'classic' | 'draft' | 'invest'
export type Strategy = 'bargain' | 'premium' | 'seasonal'
// The chest is sold as the Freezer. That key already belongs to a perk.
export type Cooling = 'cooler' | 'fridge' | 'chest'
export type Equipment = Cooling | 'jars' | 'pitcher' | 'tasting'
export const sellers = ['Lou', 'Pip', 'Bea', 'Sol'] as const
export const eventKinds = ['carnival', 'run', 'fair', 'works', 'bus', 'shower'] as const
export type EventKind = (typeof eventKinds)[number]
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
  // The usual number for this weather, whatever else is going on.
  visitors: number
  // Since edition 6 only a day with news has one.
  headline: string
  // A bus or a shower is a surprise. Nothing may show it before it starts.
  event?: EventKind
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
  fridge?: boolean
  chest?: boolean
  jars?: boolean
  // Yesterday's flyers, and the public range of guests they can bring today.
  invited?: { flavor: Flavor; low: number; high: number }
  streaks?: Partial<Record<Flavor, number>>
  lastFlavor?: Flavor
  // Prior buyers and purchase counts, per persistent customer.
  regulars: Record<string, number>
}
// One decision after 40% of the crowd has passed. Edition 5 sets its prices
// separately, so its call is only about cups.
export type NoonCall = { kind: 'hold' } | { kind: 'price'; price: number } | { kind: 'more'; flavor: Flavor; cups: number }
// A price posted after opening. The `at`th person in line is the first to pay
// it, because everybody ahead had been served. The time is where the street
// was, so a day replays the way it was played.
export interface PriceChange {
  at: number
  price: number
  time: number
  // Whoever was in view by then, from `at` on: the stand they were walking to
  // and which way. They keep walking and read the sign when they get there.
  // Markets saved before build 14 have nobody here, and those people paid the
  // price from before.
  underway?: { seat: number; direction: number }[]
}
// The first person who came into view after the price went up.
export const arriving = ({ at, underway = [] }: PriceChange) => at + underway.length
export interface Plan extends Omit<DailyPlan, 'purchases'> {
  flavor: Flavor
  cups: number
  extra?: Inventory
  // A run since rules 4 plays that edition from its first day to its last.
  edition?: 2 | 3 | 4 | 5 | 6
  // Press and freezer were shop purchases only on edition 2 orders.
  equipment?: 'press' | 'freezer' | Equipment
  scout?: number
  // Edition 3 has one refrigerator to switch on. Edition 4 runs one of its two
  // appliances. Since edition 5 they do different jobs and can both run.
  chill?: boolean
  cold?: 'fridge' | 'chest' | 'both'
  // Printed today for tomorrow's crowd.
  flyer?: Flavor
  noon?: NoonCall
  prices?: PriceChange[]
  // The second pitcher reserves a portion of the total, not extra cups.
  second?: { flavor: Flavor; cups: number }
}
// Since edition 5 the price can change all day, and the fridge and freezer do
// separate jobs.
export const flexible = (edition: Plan['edition']) => (edition ?? 0) >= 5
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
export interface Noon {
  // The morning's takings, what was left to sell and the afternoon's price.
  sold: number
  sales: Partial<Record<Flavor, number>>
  left: number
  price: number
  purchases: Inventory
  spend: number
}
export interface DayResult {
  // The order as placed. The quote covers the whole day, so a noon restock
  // adds to its bill, its batches and `available`, the cups stocked in all.
  plan: Plan
  quote: Quote
  noon?: Noon
  // Each price posted after opening, and the cups sold before it went up.
  prices?: { at: number; sold: number; price: number }[]
  // Guests with your flyer who found you sold out.
  letDown?: number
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
  // The stand whose flyer brought them.
  flyer?: number
  // They came on the tour bus.
  bus?: true
}
export interface Resolution {
  visits: Visit[]
  results: DayResult[]
  // How many had come by at noon. A morning on its own also says how many
  // are still on their way.
  noon?: number
  waiting?: number
  // Where in line a surprise started, and how long the line would have been.
  turn?: { at: number; expected: number }
}
