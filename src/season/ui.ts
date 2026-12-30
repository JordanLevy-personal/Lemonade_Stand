import { postings } from '../game/season/market'
import type { DayResult, Flavor, Perk, Plan } from '../game/season/types'
import type { Weather } from '../game/types'
export const money = (n: number) => (n < -0.0001 ? '−' : '') + '$' + Math.abs(n).toFixed(2)
export const change = (n: number) => (n > .0001 ? '+' : '') + money(n)
export const pct = (ratio: number) => Math.round(100 * ratio) + '%'
export const weather: Record<Weather, string> = { sunny: 'Sunny', hot: 'Hot', cloudy: 'Cloudy', raining: 'Rainy' }
export const tip: Record<Weather, string> = {
  sunny: 'A balanced mix suits the sunshine.',
  hot: 'Bring extra ice for the heat.',
  cloudy: 'A tart drink with just a little ice.',
  raining: 'More lemon and sugar. Skip the ice.',
}
export const fruit: Record<Flavor, string> = { classic: 'Classic', mint: 'Mint', strawberry: 'Strawberry' }
export const drinks = (plan: Plan) => !plan.cups ? 'Closed' : fruit[plan.flavor] + (plan.second ? ' + ' + fruit[plan.second.flavor] : '')
// Every price of the day, or the first and last when there were many.
export function postedPrice(result: DayResult) {
  const all = postings(result).map(p => p.price).filter((price, i, list) => price !== list[i - 1])
  return (all.length > 3 ? [all[0], all.at(-1)!] : all).map(money).join(' → ') + (all.length > 3 ? ' · ' + (all.length - 1) + ' changes' : '')
}
export const icons: Record<Perk, string> = {
  press: '🍋', freezer: '🧊', local: '🏡', special: '⭐', tour: '🚲', value: '🏷️', reserve: '🏆', loyalty: '💌',
}
export const ingredients = ['lemons', 'sugar', 'ice'] as const
