export const BUSINESS_DAY_START_MINUTES = 8 * 60
export const BUSINESS_DAY_END_MINUTES = 18 * 60
export type SceneTimeOfDay = 'morning' | 'midday' | 'afternoon' | 'dusk'

export function formatBusinessClock(progress: number): string {
  const dayMinutes = BUSINESS_DAY_END_MINUTES - BUSINESS_DAY_START_MINUTES
  const elapsedMinutes =
    progress >= 1 ? dayMinutes : Math.floor(dayMinutes * Math.max(0, Math.min(1, progress)))
  const totalMinutes = BUSINESS_DAY_START_MINUTES + elapsedMinutes
  const hour24 = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  const suffix = hour24 >= 12 ? 'PM' : 'AM'
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12

  return `${hour12}:${minutes.toString().padStart(2, '0')} ${suffix}`
}

export function sceneTimeOfDay(progress: number): SceneTimeOfDay {
  if (progress < 0.25) {
    return 'morning'
  }

  if (progress < 0.6) {
    return 'midday'
  }

  if (progress < 0.85) {
    return 'afternoon'
  }

  return 'dusk'
}
