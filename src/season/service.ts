import { useMemo } from 'react'
import { publicMarket } from '../game/season/events'
import { reputationTrail } from '../game/season/insights'
import { takingsAt } from '../game/season/market'
import { today } from '../game/season/season'
import type { Day, Season } from '../game/season/season'
import { promenade, stillToCome } from '../game/season/street'

// Where the latest day stands on the service clock. While the stand is open
// the street stops at noon and again at closing, and waits for the player.
export function useService(run: Season | undefined, receipt: boolean, elapsed: number, open?: Day) {
  const last = open ?? run?.history.at(-1)
  const street = useMemo(() => last && promenade(last), [last])
  const reputations = useMemo(() => last && last.results.map((_, i) => reputationTrail(last, i)), [last])
  const duration = street?.duration ?? 0
  const calling = open?.waiting !== undefined && elapsed >= duration
  const now = open ? Math.min(elapsed, duration) : elapsed
  const live = !!open || !!run && receipt && elapsed < duration
  const count = street?.walks.filter(w => w.handoff <= now).length ?? 0
  const rated = street?.walks.filter(w => w.handoff+0.65 <= now).length ?? 0
  const visits = last && (receipt || open) ? last.visits.slice(0, count) : undefined
  const sold = (i: number) => visits?.filter(v => v.winner === i).length ?? 0
  // Everybody who hasn't come into view yet, and would see a price posted now.
  const coming = last && street ? stillToCome(last, street, now) : 0
  // A surprise that has started. Until then nothing here may mention it.
  const turn = (open || receipt) && street?.turn && now >= street.turn.time ? street.turn : undefined
  const turned = !!turn
  const market = useMemo(() => run && publicMarket(receipt ? run.history.at(-1)!.market : today(run), turned), [run, receipt, turned])
  const call = live ? street!.calls.findLast(c => c.time <= now && now < c.time + 5) : undefined
  const stands = run && (live ? last!.starting.map((stand, i) => {
    const result = last!.results[i]
    return { ...stand, cash: result.stand.cash - result.revenue + takingsAt(result, sold(i)),
      reputation: reputations?.[i][rated-1] ?? stand.reputation }
  }) : run.stands)
  return { last, street, duration, live, calling, now, visits, sold, coming, stands, market, turn, call }
}
