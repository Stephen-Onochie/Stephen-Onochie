import type { SupabaseClient } from '@supabase/supabase-js'
import type { ProjectIdea } from '@/types/internship'

export const MAX_BUILD_DAYS = 35
export const IDEAS_PER_CARD = 3
export const OBJECTIVES_PER_IDEA = 3

export interface IdeaDraft {
  title: string
  build_days: number
  skills: string[]
  objectives: string[]
}

interface IdeaRow {
  id: string
  title: string
  skills: string[]
  // The table was created before the idea format settled: `pitch` holds the
  // build time in days and `steps` holds the objectives.
  pitch: string
  steps: string[]
  status: ProjectIdea['status']
  created_at: string
  done_at: string | null
  internship_project_idea_cards: { application_id: string }[]
}

const COLUMNS = 'id, title, skills, pitch, steps, status, created_at, done_at, internship_project_idea_cards(application_id)'

export function clampBuildDays(days: number): number {
  return Number.isFinite(days) && days > 0 ? Math.min(MAX_BUILD_DAYS, Math.max(1, Math.round(days))) : 7
}

export function buildTimeLabel(days: number): string {
  if (days < 7) return days === 1 ? '1 day' : `${days} days`
  const weeks = Math.round(days / 7)
  return weeks === 1 ? '1 week' : `${weeks} weeks`
}

const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').replace(/\.(?=\s|$)/g, '').trim()} `

/** Whether a posting asks for at least two of these skills (or the only one). */
export function postingWants(posting: string, skills: string[]): boolean {
  const text = norm(posting)
  const hits = skills.filter(s => norm(s).trim() && text.includes(norm(s))).length
  return hits >= Math.min(2, skills.length) && hits > 0
}

function toIdea(row: IdeaRow, postings: { application_id: string; content: string }[]): ProjectIdea {
  return {
    id: row.id,
    title: row.title,
    skills: row.skills,
    build_days: clampBuildDays(Number(row.pitch)),
    objectives: row.steps,
    status: row.status,
    created_at: row.created_at,
    done_at: row.done_at,
    application_ids: row.internship_project_idea_cards.map(c => c.application_id),
    helps: postings.filter(p => postingWants(p.content, row.skills)).length,
  }
}

export async function listIdeas(supabase: SupabaseClient, withCounts = true): Promise<ProjectIdea[]> {
  const [ideas, postings] = await Promise.all([
    supabase.from('internship_project_ideas').select(COLUMNS).neq('status', 'dismissed').order('created_at', { ascending: false }),
    withCounts
      ? supabase.from('internship_postings').select('application_id, content, internship_applications!inner(stage)').eq('internship_applications.stage', 'wishlist')
      : Promise.resolve({ data: [], error: null }),
  ])
  if (ideas.error) throw new Error(ideas.error.message)
  if (postings.error) throw new Error(postings.error.message)
  return (ideas.data as unknown as IdeaRow[]).map(r => toIdea(r, (postings.data ?? []) as { application_id: string; content: string }[]))
}

/** Puts a card's ideas in place: new ones are added, ones he already has are
 *  linked by name, and untouched ideas from an earlier Tailor press on this
 *  card alone are cleared so pressing again doesn't pile them up. */
export async function saveIdeas(supabase: SupabaseClient, userId: string, applicationId: string, drafts: IdeaDraft[]): Promise<number> {
  const existing = await listIdeas(supabase, false)
  const keep = new Set(drafts.map(d => d.title.trim().toLowerCase()))
  const stale = existing.filter(
    i => i.status === 'idea' && i.application_ids.length === 1 && i.application_ids[0] === applicationId && !keep.has(i.title.toLowerCase())
  )
  if (stale.length) await supabase.from('internship_project_ideas').delete().in('id', stale.map(i => i.id))

  const byTitle = new Map(existing.map(i => [i.title.toLowerCase(), i.id]))
  const fresh = drafts.filter(d => !byTitle.has(d.title.trim().toLowerCase()))
  if (fresh.length) {
    const { data, error } = await supabase
      .from('internship_project_ideas')
      .insert(fresh.map(d => ({
        user_id: userId,
        title: d.title.trim(),
        skills: d.skills,
        pitch: String(clampBuildDays(d.build_days)),
        steps: d.objectives,
      })))
      .select('id, title')
    if (error) throw new Error(error.message)
    for (const row of data) byTitle.set(row.title.toLowerCase(), row.id)
  }
  const links = drafts.flatMap(d => {
    const id = byTitle.get(d.title.trim().toLowerCase())
    return id ? [{ idea_id: id, application_id: applicationId, user_id: userId }] : []
  })
  if (links.length) {
    const { error } = await supabase
      .from('internship_project_idea_cards')
      .upsert(links, { onConflict: 'idea_id,application_id', ignoreDuplicates: true })
    if (error) throw new Error(error.message)
  }
  return links.length
}
