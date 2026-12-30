import { useMemo } from 'react'
import { reputationTrail } from '../game/season/insights'
import { takingsAt } from '../game/season/market'
import type { Day, Season } from '../game/season/season'
import { nextArrival, promenade } from '../game/season/street'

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
  const coming = last && street ? last.visits.length + (last.waiting ?? 0) - nextArrival(street, now) : 0
  const stands = run && (live ? last!.starting.map((stand, i) => {
    const result = last!.results[i]
    return { ...stand, cash: result.stand.cash - result.revenue + takingsAt(result, sold(i)),
      reputation: reputations?.[i][rated-1] ?? stand.reputation }
  }) : run.stands)
  return { last, street, duration, live, calling, now, visits, sold, coming, stands }
}
