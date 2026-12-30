import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { exportSheet, unpack } from '../src/game/season/book'

type Ledger = ReturnType<typeof exportSheet>

// A snapshot stands on its own. Never append it to an earlier pull, or the
// previous day's active run would also be counted as today's archived run.
export function phoneReport(folder: string) {
  const { records, session } = unpack(readFileSync(join(folder, 'MarketWeek-v1.json'), 'utf8'))
  const history = join(folder, 'MarketWeek-History')
  const files = existsSync(history) ? readdirSync(history).filter(f => f.endsWith('.json')).sort() : []
  const runs = files.map(file => {
    const ledger = JSON.parse(readFileSync(join(history, file), 'utf8')) as Ledger
    if (ledger.version !== 1 || !Array.isArray(ledger.daysPlayed) || !ledger.daysPlayed.length) {
      throw new Error('Unsupported or empty ledger in ' + file)
    }
    return summarize(file, ledger)
  })
  if (session?.run.history.length) runs.push(summarize('active', exportSheet(session)))
  const complete = runs.filter(r => r.complete).length
  // A completed run remains active until replaced. Its score is already
  // included in records. Earlier app versions retained only the final scores.
  if (complete > records.length) throw new Error('More finished ledgers than scores. Check the snapshot.')
  return {
    finished: records.length,
    scoresWithoutLedger: records.length - complete,
    daysPlayed: runs.reduce((total, run) => total + run.days.length, 0),
    runs,
  }
}

function summarize(source: string, ledger: Ledger) {
  const { seed, variant, rivals, rules, days, daysPlayed } = ledger
  return {
    source, seed, variant, rivals, rules: rules ?? 3, length: days, complete: daysPlayed.length === days,
    days: daysPlayed.map(({ market, announcement, turn, stands, visitors }) => ({
      // `market.event` changed the crowd. `turn` says how many had come by when
      // a surprise began, so a price that reached a later one was an answer.
      market, announcement, turn, came: visitors.length, passengers: visitors.filter(v => v.bus).length,
      noSale: visitors.filter(v => v.winner === null).length,
      stands: stands.map((s, seat) => ({
        balance: s.balance, combos: s.combos,
        name: s.stand.name, offers: s.offers, pick: s.pick, effects: s.effects,
        owned: s.stand.perks, active: s.quote.active, plan: s.plan, unitCost: s.quote.unitCost,
        batches: s.quote.batches, sales: s.sales, overnight: s.overnight, inventory: s.stand.inventory,
        equipment: { cooler: !!s.stand.cooler, pitcher: !!s.stand.pitcher, tasting: !!s.stand.tasting,
          fridge: !!s.stand.fridge, chest: !!s.stand.chest, jars: !!s.stand.jars },
        // The choices are in plan.noon and plan.prices. These say how many cups
        // had sold when each was made.
        noon: s.noon, prices: s.prices, letDown: s.letDown,
        guests: visitors.filter(v => v.flyer === seat).length,
        guestsServed: visitors.filter(v => v.flyer === seat && v.winner === seat).length,
        passengersServed: visitors.filter(v => v.bus && v.winner === seat).length,
        spend: s.quote.spend, sold: s.sold, revenue: s.revenue,
        missedAfterSellout: s.soldOut, tooPricey: s.tooPricey, lostToRival: s.lostToRival,
        satisfaction: s.sold ? s.satisfaction : null, returning: s.returning,
        cash: s.stand.cash, change: Number((s.stand.cash - s.starting.cash).toFixed(2)),
        reputation: s.stand.reputation,
      })),
    })),
  }
}

function main() {
  const { values } = parseArgs({ options: { device: { type: 'string' }, folder: { type: 'string' } } })
  if (!!values.device === !!values.folder) throw new Error('Specify --device <paired iPhone> or --folder <copied Application Support>.')
  mkdirSync('data', { recursive: true })
  const output = mkdtempSync('data/phone-')
  const folder = values.folder || join(output, 'support')
  if (values.device) {
    execFileSync('xcrun', ['devicectl', 'device', 'copy', 'from', '--device', values.device,
      '--domain-type', 'appDataContainer', '--domain-identifier', 'xyz.jordanlevy.marketweek',
      '--source', 'Library/Application Support', '--destination', folder], { stdio: 'inherit' })
  }
  const report = phoneReport(folder)
  const file = join(output, 'report.json')
  writeFileSync(file, JSON.stringify(report, null, 2) + '\n', { mode: 0o600 })
  console.log('Finished runs:', report.finished, 'Summary only:', report.scoresWithoutLedger, 'Days with details:', report.daysPlayed)
  console.log('Private balance report:', file)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
