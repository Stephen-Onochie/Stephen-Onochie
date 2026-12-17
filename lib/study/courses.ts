import type { CourseId, Readiness, StudyCheck } from '@/types/study'

export interface CourseMeta {
  id: CourseId
  code: string
  name: string
  color: string
  // Eastern wall-clock exam start; null when the course has no fixed exam.
  examAt: string | null
  examLabel: string | null
  rules: string | null
  filesUrl: string | null
}

const ONEDRIVE =
  'https://purdue0-my.sharepoint.com/personal/sonochie_purdue_edu/Documents/Sophomore/Fall%20Semester'

export const COURSES: CourseMeta[] = [
  {
    id: 'phys272',
    code: 'PHYS 272',
    name: 'Electric & Magnetic Interactions',
    color: '#B5532A',
    examAt: '2026-12-16T13:00:00-05:00',
    examLabel: 'Final · Wed Dec 16 · 1:00 PM · seat on Brightspace',
    rules: 'Closed book. 16 multiple choice in 2 hours. Equation sheet provided; calculator without connectivity.',
    filesUrl: `${ONEDRIVE}/PHYS%2027200/Final%20Exam%20Study%20Prep`,
  },
  {
    id: 'ece20869',
    code: 'ECE 20869',
    name: 'Discrete Math',
    color: '#3F6B5C',
    examAt: '2026-12-16T19:00:00-05:00',
    examLabel: 'Final · Wed Dec 16 · 7:00 PM · KRAN G016',
    rules: 'Closed book, no calculator. Handout provided.',
    filesUrl: `${ONEDRIVE}/ECE%2020869/Final%20Exam%20Prep`,
  },
  {
    id: 'ece20875',
    code: 'ECE 20875',
    name: 'Data Science',
    color: '#3D5A80',
    examAt: '2026-12-18T19:00:00-05:00',
    examLabel: 'Exam 3 · Fri Dec 18 · 7:00 PM · BHEE 129',
    rules: 'Open notes: printed course material and handwritten notes. No calculator.',
    filesUrl: `${ONEDRIVE}/ECE%2020875/Exam%203%20Prep`,
  },
  {
    id: 'math265',
    code: 'MATH 265',
    name: 'Calc 3 (UND)',
    color: '#7A5C8E',
    examAt: null,
    examLabel: null,
    rules: 'No notes, no formula sheet, no calculator.',
    filesUrl: null,
  },
]

export const COURSE_BY_ID = Object.fromEntries(COURSES.map(c => [c.id, c])) as Record<CourseId, CourseMeta>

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

// A topic is ready once it has been solved clean on two different days.
export function cleanDays(topicId: string, checks: StudyCheck[]): number {
  return new Set(checks.filter(c => c.topic_id === topicId && c.clean).map(c => c.check_date)).size
}

export function readinessOf(topicId: string, checks: StudyCheck[]): Readiness {
  const days = cleanDays(topicId, checks)
  if (days >= READY_DAYS) return 'green'
  return days === 1 ? 'yellow' : 'red'
}

// Whole calendar days from an Eastern YYYY-MM-DD date to the exam's Eastern date.
export function daysUntil(examAt: string, today: string): number {
  const toUtc = (d: string) => {
    const [y, m, day] = d.split('-').map(Number)
    return Date.UTC(y, m - 1, day)
  }
  return Math.round((toUtc(examAt.slice(0, 10)) - toUtc(today)) / 86_400_000)
}

export function examIsOver(course: string, now: Date = new Date()): boolean {
  const examAt = COURSES.find(c => c.id === course)?.examAt
  return !!examAt && new Date(examAt).getTime() < now.getTime()
}
