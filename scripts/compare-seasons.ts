// npm exec -- tsx scripts/compare-seasons.ts
// Each seat plays each other style on the same 100 markets, both ways around.
// All calculations stay in memory. No human sessions or saved telemetry.
import { strict as assert } from 'node:assert'
import { createSeason, offersFor, playDay, strategies, today, variants } from '../src/game/season/season'
import { choosePerk, rivalPlan } from '../src/game/season/rivals'
import { quote } from '../src/game/season/market'
import { recordRun } from '../src/game/season/book'
import type { Variant } from '../src/game/season/types'

const summary = []
const round = (v: number) => Math.round(v * 100) / 100
for (const variant of Object.keys(variants) as Variant[]) {
  for (const style of strategies) {
    let total = 0, wins = 0, draws = 0, picks = 0, used = 0, net = 0, satisfaction = 0, cups = 0
    let cash = 0, straws = 0, switches = 0, minted = 0, closures = 0
    for (const rival of strategies.filter(r => r !== style)) {
      for (let seed = 1; seed <= 100; seed++) {
        let run = createSeason({ seed, variant, days: 7, rivals: [rival] })
        for (let day = 1; day <= run.config.days; day++) {
          const market = today(run)
          const me = run.stands[0]
          const fee = variants[variant].price
          const pick = choosePerk(style, me, market, offersFor(run, me), fee)
          const after = pick ? { ...me, perks: [...me.perks, pick], cash: round(me.cash - fee) } : me
          const plan = rivalPlan(style, after, market, run.history.at(-1)?.results[0])
          assert(quote(after, market, plan).affordable)
          if (plan.flavor === 'strawberry') straws++
          if (plan.flavor === 'mint') minted++
          if (me.lastFlavor && me.lastFlavor !== plan.flavor) switches++
          if (plan.cups === 0) closures++
          run = playDay(run, { plan: { ...plan, edition: 2 }, pick })
          const record = run.history.at(-1)!
          assert.equal(record.visits.length, market.visitors)
          for (const r of record.results) {
            assert(r.stand.cash >= 0 && r.sold <= r.plan.cups)
            if (r.plan.cups) assert.equal(r.sold + r.soldOut + r.tooPricey + r.lostToRival, market.visitors)
          }
        }
        const stats = recordRun(run)
        total++
        picks += stats.picks.length
        used += stats.picks.filter(k => run.history.some(day => day.results[0].effects[k])).length
        cash += stats.cash
        net += stats.margin!
        const result = stats.margin || stats.rep - run.stands[1].reputation
        if (result > 0) wins++
        if (result === 0) draws++
        satisfaction += stats.satisfaction * stats.sales
        cups += stats.sales
      }
    }
    summary.push({variant, style, total, wins, draws, meanCash: round(cash/total), meanLead:round(net/total),
      meanCups:round(cups/total), satisfaction:round(satisfaction/cups), picks, used,
      strawberryDays:straws, mintDays:minted, switches, closures})
  }
}
console.log(JSON.stringify(summary,null,2))
