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
export const postedPrice = ({ plan, noon }: DayResult) => money(plan.price) + (noon && noon.price !== plan.price ? ' → ' + money(noon.price) : '')
export const icons: Record<Perk, string> = {
  press: '🍋', freezer: '🧊', local: '🏡', special: '⭐', tour: '🚲', value: '🏷️', reserve: '🏆', loyalty: '💌',
}
export const ingredients = ['lemons', 'sugar', 'ice'] as const
