import { useMemo } from 'react'
import { reputationTrail } from '../game/season/insights'
import type { Season } from '../game/season/season'
import { promenade } from '../game/season/street'

// Where the latest day stands on the service clock.
export function useService(run: Season | undefined, receipt: boolean, elapsed: number) {
  const last = run?.history.at(-1)
  const street = useMemo(() => last && promenade(last), [last])
  const reputations = useMemo(() => last && last.results.map((_, i) => reputationTrail(last, i)), [last])
  const duration = street?.duration ?? 0
  const live = !!run && receipt && elapsed < duration
  const count = street?.walks.filter(w => w.handoff <= elapsed).length ?? 0
  const rated = street?.walks.filter(w => w.handoff+0.65 <= elapsed).length ?? 0
  const visits = last && receipt ? last.visits.slice(0, count) : undefined
  const sold = (i: number) => visits?.filter(v => v.winner === i).length ?? 0
  const stands = run && (live ? last!.starting.map((stand, i) => {
    const result = last!.results[i]
    return { ...stand, cash: result.stand.cash - result.plan.price * (result.sold - sold(i)),
      reputation: reputations?.[i][rated-1] ?? stand.reputation }
  }) : run.stands)
  return { last, street, duration, live, visits, sold, stands }
}
