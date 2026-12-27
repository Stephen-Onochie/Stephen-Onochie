import { NextResponse } from 'next/server'
import { NO_STORE, errorJson, requireOwner } from '@/lib/auth/owner'
import { createClient } from '@/lib/supabase/server'
import { easternDateStr } from '@/lib/dates'
import { addProjectToAboutMe } from '@/lib/internship/about-me'
import { listIdeas } from '@/lib/internship/project-ideas'

export const dynamic = 'force-dynamic'

const MONTH = /^20\d\d-(0[1-9]|1[0-2])$/
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && !!x.trim()) : [])

export async function GET() {
  const userId = await requireOwner()
  if (typeof userId !== 'string') return userId
  try {
    return NextResponse.json({ ideas: await listIdeas(await createClient()) }, { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}

export async function PATCH(request: Request) {
  const userId = await requireOwner()
  if (typeof userId !== 'string') return userId
  const body = await request.json().catch(() => null)
  const id = typeof body?.id === 'string' ? body.id : ''
  const bad = (error: string) => NextResponse.json({ error }, { status: 400, headers: NO_STORE })
  try {
    const supabase = await createClient()
    if (['idea', 'building', 'dismissed'].includes(body?.status)) {
      const { error } = await supabase.from('internship_project_ideas').update({ status: body.status }).eq('id', id)
      if (error) throw new Error(error.message)
      return NextResponse.json({ ideas: await listIdeas(supabase) }, { headers: NO_STORE })
    }
    if (body?.status !== 'done') return bad('Unknown change')

    const project = {
      name: typeof body.name === 'string' ? body.name.trim() : '',
      place: typeof body.place === 'string' ? body.place.trim() : '',
      start: String(body.start ?? ''),
      end: String(body.end ?? ''),
      skills: strings(body.skills),
      facts: strings(body.facts),
    }
    const thisMonth = easternDateStr().slice(0, 7)
    if (!project.name) return bad('Give the project a name.')
    if (!project.facts.length) return bad('Write at least one line about what you built.')
    if (!MONTH.test(project.start) || !MONTH.test(project.end)) return bad('Pick the months you started and finished.')
    if (project.start > project.end) return bad('The start month is after the finish month.')
    if (project.end > thisMonth) return bad('The finish month is in the future.')

    const [{ data: idea }, { data: profile, error }] = await Promise.all([
      supabase.from('internship_project_ideas').select('id, status').eq('id', id).maybeSingle(),
      supabase.from('internship_profile').select('content, updated_at').maybeSingle(),
    ])
    if (error) throw new Error(error.message)
    if (!idea) return bad('That idea no longer exists.')
    if (idea.status === 'done') return bad('That project is already in About Me.')
    if (!profile) return bad('Fill in About Me first.')

    // Matching updated_at keeps an About Me edit made in another tab from being overwritten.
    const now = new Date().toISOString()
    const { data: saved, error: saveErr } = await supabase
      .from('internship_profile')
      .update({ content: addProjectToAboutMe(profile.content, project), previous_content: profile.content, updated_at: now })
      .eq('user_id', userId)
      .eq('updated_at', profile.updated_at)
      .select('user_id')
    if (saveErr) throw new Error(saveErr.message)
    if (!saved?.length) return bad('About Me changed while this was saving. Try again.')

    const { error: doneErr } = await supabase
      .from('internship_project_ideas')
      .update({ status: 'done', done_at: now, title: project.name })
      .eq('id', id)
    if (doneErr) throw new Error(doneErr.message)
    return NextResponse.json({ ideas: await listIdeas(supabase) }, { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
