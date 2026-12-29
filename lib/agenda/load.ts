import type { SupabaseClient } from '@supabase/supabase-js'
import { addDaysToDateStr, todayEastern } from '@/lib/dates'
import { isHiddenNonUS } from '@/lib/internship/location'
import type { Application } from '@/types/internship'
import { buildAgenda, type AgendaData, type AgendaItem } from './build'

// The browser relies on RLS; service-role callers must pass `userId`. A module
// whose read fails is left out rather than taking the whole list down.
export async function loadAgenda(db: SupabaseClient, userId?: string, now: Date = new Date()): Promise<AgendaItem[]> {
  const today = todayEastern()
  const since = addDaysToDateStr(today, -14)
  const iso = now.toISOString()
  const inDays = (n: number) => new Date(now.getTime() + n * 86_400_000).toISOString()

  const read = (table: string, columns: string) => {
    const q = db.from(table).select(columns)
    return userId ? q.eq('user_id', userId) : q
  }
  const rows = async <T>(q: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> => {
    const { data, error } = await q
    if (error) console.error('agenda read failed', error)
    return error ? [] : ((data as T[]) ?? [])
  }

  const [courses, assignments, objectives, interviewRows, contacts, deadlines, bubbles, fasts, waves, wavesSettings, reading, readingSettings, nodes, scanSettings] =
    await Promise.all([
      rows<AgendaData['courses'][number]>(read('study_courses', 'slug, code, name').is('archived_at', null).order('sort')),
      rows<AgendaData['assignments'][number]>(
        read('study_assignments', 'id, course, title, kind, status, opens_at, due_at, target_date, sort')
          .in('status', ['todo', 'in_progress']).or(`due_at.is.null,due_at.gte.${iso}`)
      ),
      rows<AgendaData['objectives'][number]>(read('study_objectives', 'course, minutes, plan_date').is('done_at', null).lte('plan_date', today)),
      rows<{ id: string; type: string; scheduled_at: string; application_id: string | null }>(
        read('internship_interviews', 'id, type, scheduled_at, application_id').gte('scheduled_at', iso).lte('scheduled_at', inDays(8))
      ),
      rows<AgendaData['contacts'][number]>(
        read('internship_contacts', 'id, name, company, next_action, next_action_date')
          .lte('next_action_date', inDays(1)).neq('pipeline_state', 'dormant').order('next_action_date')
      ),
      rows<AgendaData['deadlines'][number] & Pick<Application, 'stage' | 'created_via' | 'location'>>(
        read('internship_applications', 'id, company, role_title, deadline, stage, created_via, location')
          .eq('stage', 'wishlist').gte('deadline', inDays(-1)).lte('deadline', inDays(4)).order('deadline').limit(5)
      ),
      rows<AgendaData['bubbles'][number]>(read('bubbles', 'id, title, expires_at').eq('saved', false).gt('expires_at', iso).lte('expires_at', inDays(1))),
      rows<AgendaData['fasts'][number]>(read('fast_sessions', 'id, started_at').is('ended_at', null)),
      rows<AgendaData['waves'][number]>(read('waves_sessions', 'session_date, session_type').gte('session_date', since)),
      rows<{ wash_day: number }>(read('waves_settings', 'wash_day')),
      rows<AgendaData['reading'][number]>(read('reading_sessions', 'session_date, minutes').gte('session_date', since)),
      rows<{ daily_goal_minutes: number }>(read('reading_settings', 'daily_goal_minutes')),
      rows<AgendaData['nodes'][number]>(read('compute_node_status', 'host_name, received_at')),
      rows<{ us_only: boolean }>(read('internship_settings', 'us_only')),
    ])

  const appIds = interviewRows.flatMap(i => (i.application_id ? [i.application_id] : []))
  const companies = appIds.length
    ? await rows<{ id: string; company: string }>(read('internship_applications', 'id, company').in('id', appIds))
    : []

  return buildAgenda(
    {
      courses,
      assignments,
      objectives,
      interviews: interviewRows.map(i => ({ ...i, company: companies.find(c => c.id === i.application_id)?.company ?? null })),
      contacts,
      deadlines: deadlines.filter(d => !isHiddenNonUS(d, scanSettings[0]?.us_only ?? true)),
      bubbles,
      fasts,
      waves,
      washDay: wavesSettings[0]?.wash_day ?? null,
      reading,
      readingGoal: readingSettings[0]?.daily_goal_minutes ?? null,
      nodes,
    },
    now
  )
}
