import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  StudyAssignment, StudyCheck, StudyCourse, StudyError, StudyObjective, StudyTopic,
} from '@/types/study'

export interface StudyData {
  courses: StudyCourse[]
  assignments: StudyAssignment[]
  topics: StudyTopic[]
  objectives: StudyObjective[]
  checks: StudyCheck[]
  errors: StudyError[]
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))

// numeric columns arrive from PostgREST as strings.
export function toAssignment(row: Record<string, unknown>): StudyAssignment {
  return { ...(row as unknown as StudyAssignment), points_possible: num(row.points_possible), points_earned: num(row.points_earned) }
}

export async function loadStudy(db: SupabaseClient): Promise<StudyData> {
  const [c, a, t, o, k, e] = await Promise.all([
    db.from('study_courses').select('*').order('sort'),
    db.from('study_assignments').select('*').order('due_at', { nullsFirst: false }).order('sort'),
    db.from('study_topics').select('*').order('sort'),
    db.from('study_objectives').select('*').order('plan_date').order('sort'),
    db.from('study_checks').select('*'),
    db.from('study_errors').select('*').order('created_at', { ascending: false }),
  ])
  const failed = c.error ?? a.error ?? t.error ?? o.error ?? k.error ?? e.error
  if (failed) throw failed
  return {
    courses: (c.data ?? []) as StudyCourse[],
    assignments: (a.data ?? []).map(toAssignment),
    topics: (t.data ?? []) as StudyTopic[],
    objectives: (o.data ?? []) as StudyObjective[],
    checks: (k.data ?? []) as StudyCheck[],
    errors: (e.data ?? []) as StudyError[],
  }
}

export type AssignmentPatch = Partial<Omit<StudyAssignment, 'id'>>

// Finishing or reopening keeps done_at in step with status, so no caller has
// to remember it.
export function withDoneAt(patch: AssignmentPatch): AssignmentPatch {
  if (patch.status === undefined) return patch
  return { ...patch, done_at: patch.status === 'done' ? new Date().toISOString() : null }
}

export async function updateAssignment(db: SupabaseClient, id: string, patch: AssignmentPatch) {
  return db.from('study_assignments').update(withDoneAt(patch)).eq('id', id)
}
