import type { SupabaseClient } from '@supabase/supabase-js'
import { todoUserId } from '@/lib/todo/admin'
import type { AssignmentKind, AssignmentStatus, StudyAssignment } from '@/types/study'
import { toAssignment, withDoneAt } from './supabase'

// Service-role Study access for the MCP tools: RLS is bypassed, so every query
// is filtered by the owner's uid.

export interface AssignmentInput {
  course: string
  title: string
  kind?: AssignmentKind
  grade_group?: string | null
  opens_at?: string | null
  due_at?: string | null
  target_date?: string | null
  points_possible?: number | null
  minutes?: number | null
  notes?: string | null
  link?: string | null
}

export async function adminListCourses(db: SupabaseClient) {
  const { data, error } = await db
    .from('study_courses')
    .select('slug, code, name, term, kind, instructor, rules, grading, ai_policy, archived_at')
    .eq('user_id', todoUserId())
    .order('sort')
  if (error) throw error
  return data ?? []
}

export async function adminListAssignments(
  db: SupabaseClient,
  f: { course?: string; status?: 'open' | 'done' | 'all'; due_before?: string }
): Promise<StudyAssignment[]> {
  let q = db.from('study_assignments').select('*').eq('user_id', todoUserId())
  if (f.course) q = q.eq('course', f.course)
  if (f.status === 'open' || !f.status) q = q.in('status', ['todo', 'in_progress'])
  if (f.status === 'done') q = q.eq('status', 'done')
  if (f.due_before) q = q.lte('due_at', f.due_before)
  const { data, error } = await q.order('due_at', { nullsFirst: false }).order('sort')
  if (error) throw error
  return (data ?? []).map(toAssignment)
}

export async function adminAddAssignments(db: SupabaseClient, items: AssignmentInput[]): Promise<StudyAssignment[]> {
  const userId = todoUserId()
  const rows = items.map((a, i) => ({ ...a, user_id: userId, sort: i }))
  const { data, error } = await db.from('study_assignments').insert(rows).select('*')
  if (error) throw error
  return (data ?? []).map(toAssignment)
}

export async function adminUpdateAssignment(
  db: SupabaseClient,
  id: string,
  patch: Partial<AssignmentInput> & { status?: AssignmentStatus; points_earned?: number | null }
): Promise<StudyAssignment> {
  const { data, error } = await db
    .from('study_assignments')
    .update(withDoneAt(patch))
    .eq('id', id)
    .eq('user_id', todoUserId())
    .select('*')
    .single()
  if (error) throw error
  return toAssignment(data)
}
