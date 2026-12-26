import { defaultBalanceConfig } from '../balance'
import { emptyInventory } from '../engine'
import { nextInt } from '../rng'
import { marketFor, quote, resolveDay } from './market'
import { choosePerk, rivalInfo, rivalPlan } from './rivals'
import { flavors, perks } from './types'
import type { Market, Perk, Plan, Resolution, Stand, Strategy, Variant } from './types'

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
}
export interface Move {
  plan: Plan
  pick: Perk | null
}
export interface Day extends Resolution {
  market: Market
  starting: Stand[]
  offers: Perk[][]
  picks: (Perk | null)[]
}
export interface Season {
  config: Config
  history: Day[]
  stands: Stand[]
}

export function drawDays(days: Config['days']): number[] {
  return days === 7 ? [1, 4] : days === 14 ? [1, 4, 8, 11] : [1, 5, 10, 15, 20, 25]
}

export function createSeason(config: Config): Season {
  if (!Number.isInteger(config.seed) || config.seed <= 0 || config.seed > 0xffffffff ||
    ![7, 14, 30].includes(config.days) || !Object.hasOwn(variants, config.variant) ||
    !config.rivals.every(s => strategies.includes(s)) || new Set(config.rivals).size !== config.rivals.length) {
    throw new Error('Invalid market setup.')
  }
  const names = ['You', ...config.rivals.map(s => rivalInfo[s].name)]
  const stands = names.map(name => ({
    name, cash: defaultBalanceConfig.startingMoney, reputation: defaultBalanceConfig.startingReputation,
    inventory: emptyInventory(), perks: [], regulars: {},
  }))
  return { config, history: [], stands }
}

export function today(run: Season): Market {
  return marketFor(run.config.seed, run.history.length + 1, run.stands.length)
}

// First week's two offers never overlap. Later rounds rotate through the
// remaining tools in seeded order. Skipping a purchase doesn't reroll an offer.
export function offersFor(run: Season, stand: Stand): Perk[] {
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
  return [...deck.slice(offset), ...deck.slice(0, offset)].filter(p => !stand.perks.includes(p)).slice(0, 3)
}

export function applyPick(stand: Stand, pick: Perk | null, fee: number): Stand {
  if (!pick) return stand
  if (stand.perks.includes(pick) || fee > stand.cash) throw new Error('Upgrade unavailable.')
  return { ...stand, cash: Math.round((stand.cash - fee) * 100) / 100, perks: [...stand.perks, pick] }
}

export function validPlan(plan: Plan): boolean {
  const { recipe, cups, price, extra } = plan
  const whole = (n: number) => Number.isSafeInteger(n) && n >= 0
  return whole(cups) && flavors.includes(plan.flavor) && price >= 0 && Number.isSafeInteger(Math.round(price * 100)) &&
    Math.round(price * 100) / 100 === price &&
    (!extra || [extra.lemons, extra.sugar, extra.ice].every(whole)) &&
    [recipe.lemons, recipe.sugar].every(n => n >= 0.1 && n <= 5 && whole(n * 10)) &&
    whole(recipe.ice) && recipe.ice <= 5
}

export function starterPlan(run: Season): Plan {
  const market = today(run)
  const last = run.history.at(-1)?.results[0].plan
  const plan: Plan = {
    recipe: last?.recipe ?? { lemons: 2, sugar: 2, ice: 2 },
    price: last?.price ?? 2,
    flavor: last?.flavor ?? 'classic',
    cups: last?.cups ? Math.min(market.visitors, last.cups) :
      Math.min(Math.ceil(market.visitors / run.stands.length), 10),
  }
  while (plan.cups > 1 && !quote(run.stands[0], market, plan).affordable) plan.cups--
  return plan
}

export function playDay(run: Season, move: Move): Season {
  const { stands, history, config } = run
  if (history.length >= config.days) throw new Error('Season complete.')
  const market = today(run)
  const fee = variants[config.variant].price
  const offers = stands.map(s => offersFor(run, s))
  const picks = stands.map((stand, i) => {
    const pick = i === 0 ? move.pick : choosePerk(config.rivals[i - 1], stand, market, offers[i], fee)
    if (pick !== null && !offers[i].includes(pick)) throw new Error('Choose an offered upgrade or pass.')
    return pick
  })
  const ready = stands.map((s, i) => applyPick(s, picks[i], fee))
  const plans = ready.map((s, i) => i === 0 ? move.plan :
    rivalPlan(config.rivals[i - 1], s, market, history.at(-1)?.results[i]))
  plans.forEach((plan, i) => {
    if (!validPlan(plan) || !quote(ready[i], market, plan).affordable) throw new Error('Check the order and available cash.')
  })
  const resolution = resolveDay(config.seed, market, ready, plans)
  const day = { market, starting: stands, offers, picks, ...resolution }
  return { config, history: [...history, day], stands: day.results.map(r => r.stand) }
}

export function standings(run: Season) {
  return [...run.stands].sort((a, b) => b.cash - a.cash || b.reputation - a.reputation)
}

export function sameMarket(a: Config, b: Config) {
  return a.seed === b.seed && a.days === b.days && a.rivals.join() === b.rivals.join()
}
