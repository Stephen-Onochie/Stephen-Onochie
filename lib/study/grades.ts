import type { Grading, StudyAssignment } from '@/types/study'

export interface GroupStanding {
  key: string
  label: string
  points: number
  graded: number
  earned: number
  possible: number
  dropped: number
}

export interface CourseStanding {
  groups: GroupStanding[]
  // Points earned and attempted among graded items that count.
  earned: number
  possible: number
  // earned / possible, or null before anything is graded.
  percent: number | null
  // Points gone for good, against a course total of `total`.
  lost: number
  total: number
  target: string | null
  // How many points the target letter lets you lose in the whole course.
  budget: number | null
  // The best final grade still reachable, as a letter.
  bestLetter: string | null
}

const isGraded = (a: StudyAssignment) =>
  a.status === 'done' && a.points_earned !== null && a.points_possible !== null && a.points_possible > 0

export function letterFor(points: number, grading: Grading): string | null {
  const steps = [...grading.scale].sort((a, b) => b.min - a.min)
  return steps.find(s => points >= s.min)?.letter ?? steps.at(-1)?.letter ?? null
}

// Drop-lowest is applied to what is graded so far. Whichever item ends up
// lowest is the one dropped, so counting today's lowest as dropped is the
// honest best case rather than a guess.
export function courseStanding(grading: Grading, assignments: StudyAssignment[]): CourseStanding {
  const groups = grading.groups.map(g => {
    const graded = assignments.filter(a => a.grade_group === g.key && isGraded(a))
    const byRatio = [...graded].sort(
      (a, b) => a.points_earned! / a.points_possible! - b.points_earned! / b.points_possible!
    )
    const dropped = Math.min(g.drop_lowest ?? 0, Math.max(0, graded.length - 1))
    const counted = byRatio.slice(dropped)
    return {
      key: g.key,
      label: g.label,
      points: g.points,
      graded: graded.length,
      earned: counted.reduce((s, a) => s + a.points_earned!, 0),
      possible: counted.reduce((s, a) => s + a.points_possible!, 0),
      dropped,
    }
  })
  const earned = groups.reduce((s, g) => s + g.earned, 0)
  const possible = groups.reduce((s, g) => s + g.possible, 0)
  const total = grading.groups.reduce((s, g) => s + g.points, 0)
  const lost = Math.max(0, possible - earned)
  const targetStep = grading.target ? grading.scale.find(s => s.letter === grading.target) : undefined
  return {
    groups,
    earned,
    possible,
    percent: possible > 0 ? (earned / possible) * 100 : null,
    lost,
    total,
    target: targetStep?.letter ?? null,
    budget: targetStep ? total - targetStep.min : null,
    bestLetter: letterFor(total - lost, grading),
  }
}

export function formatPoints(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}
