import { addDaysToDateStr } from '@/lib/dates'
import type { HairAngle, HairPhoto } from '@/types/hair'

export const ANGLES: { id: HairAngle; label: string; tip: string }[] = [
  { id: 'left', label: 'Left temple', tip: 'Turn your head so your left temple faces the camera.' },
  { id: 'right', label: 'Right temple', tip: 'Turn your head so your right temple faces the camera.' },
  { id: 'front', label: 'Front', tip: 'Face the camera with your whole hairline showing.' },
  { id: 'crown', label: 'Crown', tip: 'Hold the phone above and behind your head. The timer is on.' },
]

export const angleLabel = (id: HairAngle) => ANGLES.find(a => a.id === id)!.label

type Dated = Pick<HairPhoto, 'angle' | 'taken_on' | 'created_at'>

const dayNumber = (dateStr: string) => Date.parse(dateStr) / 86_400_000

/** The Sunday that starts the week containing a YYYY-MM-DD date. */
export function weekOf(dateStr: string): string {
  return addDaysToDateStr(dateStr, -new Date(dateStr).getUTCDay())
}

export const nextSunday = (dateStr: string) => addDaysToDateStr(weekOf(dateStr), 7)

/** Week 0 is the week of the first photo. */
export function weekNumber(first: string, dateStr: string): number {
  return Math.round((dayNumber(weekOf(dateStr)) - dayNumber(weekOf(first))) / 7)
}

export function byDate<T extends Dated>(photos: T[]): T[] {
  return [...photos].sort((a, b) => a.taken_on.localeCompare(b.taken_on) || a.created_at.localeCompare(b.created_at))
}

/** Newest week first; inside a week, in the order the angles are shot. */
export function groupWeeks<T extends Dated>(photos: T[]): { week: string; number: number; photos: T[] }[] {
  const sorted = byDate(photos)
  if (!sorted.length) return []
  const groups = new Map<string, T[]>()
  for (const p of sorted) {
    const week = weekOf(p.taken_on)
    groups.set(week, [...(groups.get(week) ?? []), p])
  }
  const order = (p: T) => ANGLES.findIndex(a => a.id === p.angle)
  return [...groups]
    .map(([week, list]) => ({
      week,
      number: weekNumber(sorted[0].taken_on, week),
      photos: [...list].sort((a, b) => order(a) - order(b)),
    }))
    .reverse()
}

/** Angles still to shoot this week; all four once the week is complete. */
export function anglesToShoot(photos: Dated[], today: string): HairAngle[] {
  const taken = new Set(photos.filter(p => weekOf(p.taken_on) === weekOf(today)).map(p => p.angle))
  const left = ANGLES.map(a => a.id).filter(id => !taken.has(id))
  return left.length ? left : ANGLES.map(a => a.id)
}

/** First and latest photo of an angle, or null until two different weeks have one. */
export function firstAndLatest<T extends Dated>(photos: T[], angle: HairAngle): [T, T] | null {
  const mine = byDate(photos.filter(p => p.angle === angle))
  const first = mine[0]
  const latest = mine[mine.length - 1]
  return first && weekOf(first.taken_on) !== weekOf(latest.taken_on) ? [first, latest] : null
}

export function formatDay(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
}
