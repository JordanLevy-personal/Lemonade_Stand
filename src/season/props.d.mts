export type Prop = 'wheel' | 'legs' | 'fair' | 'carnival' | 'run' | 'works' | 'bus'
export const props: Record<Prop, readonly [number, number]>
export function prop(name: Prop): string
export const flags: Partial<Record<string, readonly string[]>>
