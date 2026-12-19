import type { Readiness, StudyCheck, StudyCourse } from '@/types/study'

export const READY_DAYS = 2

export const READINESS_COLOR: Record<Readiness, string> = {
  red: '#B5452F',
  yellow: '#C9A84C',
  green: '#4F7A4A',
}

export const READINESS_LABEL: Record<Readiness, string> = {
  red: 'Not yet',
  yellow: '1 clean day',
  green: 'Ready',
}

export const FALLBACK_COLOR = '#8C7355'

// A topic is ready once it has been solved clean on two different days.
export function cleanDays(topicId: string, checks: StudyCheck[]): number {
  return new Set(checks.filter(c => c.topic_id === topicId && c.clean).map(c => c.check_date)).size
}

export function readinessOf(topicId: string, checks: StudyCheck[]): Readiness {
  const days = cleanDays(topicId, checks)
  if (days >= READY_DAYS) return 'green'
  return days === 1 ? 'yellow' : 'red'
}

// Whole calendar days between two Eastern YYYY-MM-DD dates.
export function daysBetween(from: string, to: string): number {
  const toUtc = (d: string) => {
    const [y, m, day] = d.split('-').map(Number)
    return Date.UTC(y, m - 1, day)
  }
  return Math.round((toUtc(to.slice(0, 10)) - toUtc(from)) / 86_400_000)
}

export function activeCourses(courses: StudyCourse[]): StudyCourse[] {
  return courses.filter(c => !c.archived_at).sort((a, b) => a.sort - b.sort || a.code.localeCompare(b.code))
}

export function courseLookup(courses: StudyCourse[]): (slug: string) => Pick<StudyCourse, 'slug' | 'code' | 'name' | 'color'> {
  const bySlug = new Map(courses.map(c => [c.slug, c]))
  return slug => bySlug.get(slug) ?? { slug, code: slug.toUpperCase(), name: slug, color: FALLBACK_COLOR }
}
