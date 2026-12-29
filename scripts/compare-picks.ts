// npm exec -- tsx scripts/compare-picks.ts
// Seven days, seeds 1–100, each player strategy against both other strategies.
// Compare to passing within the same mode. The opponent drafts and adapts as usual.
import { strict as assert } from 'node:assert'
import { choosePerk, rivalPlan } from '../src/game/season/rivals'
import { applyPick, createSeason, offersFor, playDay, strategies, today, variants } from '../src/game/season/season'
import type { Season } from '../src/game/season/season'
import { perks } from '../src/game/season/types'
import type { Perk, Strategy } from '../src/game/season/types'

function simulate(start: Season, style: Strategy, perk: Perk | null) {
  const [player, opponent] = start.stands
  const ready = applyPick(player, perk, variants[start.config.variant].price)
  // Give every perk the same markets, even when it wasn't dealt. Pre-apply
  // off-menu picks to this seat only, without changing the opponent's offers.
  const offMenu = perk && !offersFor(start, player).includes(perk)
  let run = offMenu ? { ...start, stands: [ready, opponent] } : start
  let used = 0
  for (let day = 1; day <= start.config.days; day++) {
    const stand = day === 1 ? ready : run.stands[0]
    const plan = rivalPlan(style, stand, today(run), run.history.at(-1)?.results[0])
    run = playDay(run, { plan: { ...plan, edition: 2 }, pick: day === 1 && !offMenu ? perk : null })
    if (perk && run.history.at(-1)!.results[0].effects[perk]) used++
  }
  assert.deepEqual(run.stands[0].perks, perk ? [perk] : [])
  return { cents: Math.round(run.stands[0].cash * 100), used }
}

interface Pair {
  style: Strategy
  pick: Perk | 'policy'
  delta: number
  used: number
}

function summarize(pairs: Pair[]) {
  const n = pairs.length
  const dollars = pairs.reduce((sum, p) => sum + p.delta, 0) / (100 * n)
  const better = pairs.filter(p => p.delta > 0).length / n
  const days = pairs.reduce((sum, p) => sum + p.used, 0) / n
  return [dollars.toFixed(2), (100 * better).toFixed(1) + '%', days.toFixed(1)].join(' / ')
}

console.log('Mean net $ vs pass / % ending richer / mean days with a recorded effect')
console.log('Each style has 200 pairs. Policy uses the actual day 1 offer. Player always passes on day 4.')
for (const variant of ['draft', 'invest'] as const) {
  const fee = variants[variant].price
  const pairs: Pair[] = []
  for (let seed = 1; seed <= 100; seed++) {
    for (const style of strategies) {
      for (const opponent of strategies) {
        if (opponent === style) continue
        const start = createSeason({ seed, variant, days: 7, rivals: [opponent] })
        const pass = simulate(start, style, null)
        const player = start.stands[0]
        const choice = choosePerk(style, player, today(start), offersFor(start, player), fee)
        if (!choice) pairs.push({ style, pick: 'policy', delta: 0, used: 0 })
        for (const pick of perks) {
          const result = simulate(start, style, pick)
          const pair = { style, pick, delta: result.cents - pass.cents, used: result.used }
          pairs.push(pair)
          if (pick === choice) pairs.push({ ...pair, pick: 'policy' })
        }
      }
    }
  }
  console.log(variants[variant].name + ' ($' + fee + ')')
  console.table([...perks, 'policy'].map(pick => {
    const group = pairs.filter(p => p.pick === pick)
    assert.equal(group.length, 100 * strategies.length * (strategies.length - 1))
    const columns = strategies.map(style => [style, summarize(group.filter(p => p.style === style))])
    return { pick, ...Object.fromEntries(columns), all: summarize(group) }
  }))
}
