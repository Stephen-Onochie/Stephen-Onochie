import { randomUUID } from 'node:crypto'
import { NextResponse, after } from 'next/server'
import { NO_STORE, requireOwner } from '@/lib/auth/owner'
import { createClient } from '@/lib/supabase/server'
import { missingFromAboutMe, parseAboutMe } from '@/lib/internship/about-me'
import { mergeBio } from '@/lib/internship/notes'
import { startCopy } from '@/lib/internship/onedrive'
import { fetchPostingText, savePosting } from '@/lib/internship/posting'
import { findPostingCopy } from '@/lib/internship/posting-search'
import { listIdeas, saveIdeas } from '@/lib/internship/project-ideas'
import { assembleResume, resumeFileName } from '@/lib/internship/resume'
import { buildResumePdf } from '@/lib/internship/resume-pdf'
import { draftResume, reviewBullets } from '@/lib/internship/tailor'
import type { TailorEvent, TailorStage } from '@/lib/internship/tailor-progress'
import type { Application, InternshipDocument, TailorResult } from '@/types/internship'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

const BUCKET = 'internship-docs'

class Problem extends Error {}

export async function POST(request: Request) {
  const userId = await requireOwner()
  if (typeof userId !== 'string') return userId
  const body = await request.json().catch(() => null)
  const applicationId = typeof body?.application_id === 'string' ? body.application_id : ''
  const supabase = await createClient()

  const encoder = new TextEncoder()
  let open = true
  let stream!: ReadableStreamDefaultController<Uint8Array>
  const reply = new ReadableStream<Uint8Array>({
    start(controller) {
      stream = controller
    },
    cancel() {
      open = false
    },
  })
  const send = (event: TailorEvent) => {
    if (open) stream.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
  }

  const work = tailor(supabase, userId, applicationId, stage => send({ stage }))
    .then(
      result => send({ result }),
      e => {
        if (!(e instanceof Problem)) console.error('tailor failed', e)
        send({ error: e instanceof Error ? e.message : String(e) })
      }
    )
    .finally(() => {
      if (open) stream.close()
      open = false
    })
  // Finishes the resume even if the browser goes away mid-stream.
  after(work)

  return new NextResponse(reply, {
    headers: { ...NO_STORE, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'X-Accel-Buffering': 'no' },
  })
}

async function tailor(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  applicationId: string,
  onStage: (stage: TailorStage) => void
): Promise<TailorResult> {
  onStage('reading')
  const [{ data: app }, { data: profile }, { data: settings }, { data: saved }, ideas] = await Promise.all([
    supabase.from('internship_applications').select('*').eq('id', applicationId).maybeSingle<Application>(),
    supabase.from('internship_profile').select('content').maybeSingle(),
    supabase.from('internship_settings').select('resume_gpa_line').maybeSingle(),
    supabase.from('internship_postings').select('content, pasted').eq('application_id', applicationId).maybeSingle(),
    listIdeas(supabase, false),
  ])
  if (!app) throw new Problem('That card no longer exists')

  const about = parseAboutMe(profile?.content ?? '')
  const missing = missingFromAboutMe(about)
  if (missing.length) throw new Problem(`Fill in About Me first. Missing: ${missing.join(', ')}.`)

  // Pasted text is from before Tailor read postings itself, and was often a
  // summary rather than the posting, so the real page is tried again.
  let posting: string = saved && !saved.pasted ? saved.content : ''
  let copyUrl: string | null = null
  let check = null
  if (!posting) {
    posting = (app.job_url && (await fetchPostingText(app.job_url))) || ''
    if (!posting) {
      onStage('searching')
      const copy = await findPostingCopy(app)
      posting = copy?.text ?? ''
      copyUrl = copy?.url ?? null
    }
    if (!posting) {
      throw new Problem(
        `${app.company}'s site blocked the tracker, and no other copy of this posting turned up. Check that the Job URL opens this exact job, then try again.`
      )
    }
    check = await savePosting(supabase, userId, app.id, posting)
  }

  const built = ideas.filter(i => i.status === 'done').map(i => i.title)
  onStage('matching')
  const draft = await draftResume({
    about,
    company: app.company,
    roleTitle: app.role_title,
    location: app.location,
    posting,
    existingIdeas: ideas.filter(i => i.status !== 'done').map(i => i.title),
    builtFromIdeas: built,
    onStage,
  })
  onStage('proofreading')
  const reviewed = await reviewBullets(about, draft)
  const { resume, report } = assembleResume(about, reviewed, draft.track, settings?.resume_gpa_line ?? '', built)
  if (!resume.entries.length || !resume.skills.length) {
    throw new Problem('Nothing in the draft could be traced back to About Me, so no resume was saved. Try again, or add more facts there.')
  }
  onStage('building')
  const { pdf, trimmed } = await buildResumePdf(resume)

  const folder = `${userId}/${app.id}/tailored`
  const { data: named } = await supabase
    .from('internship_documents')
    .select('id, application_id, label, file_url, synced_at, replaces_synced')
    .like('file_url', `${userId}/%/tailored/%`)
  const older = (named ?? []).filter(d => d.application_id === app.id)
  const own = older.find(d => d.label.startsWith('StephenOnochie-') && d.label.endsWith('.pdf'))
  const label = own?.label ?? resumeFileName(app.company, (named ?? []).filter(d => d.application_id !== app.id).map(d => d.label))

  const path = `${folder}/${Date.now()}.pdf`
  const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, pdf, { contentType: 'application/pdf' })
  if (upErr) throw upErr
  const { data: document, error: docErr } = await supabase
    .from('internship_documents')
    .insert({
      user_id: userId,
      application_id: app.id,
      label,
      file_url: path,
      type: 'resume',
      sync_token: randomUUID(),
      replaces_synced: !!own && (!!own.synced_at || own.replaces_synced),
    })
    .select('*')
    .single<InternshipDocument>()
  if (docErr) throw new Error(docErr.message)
  if (older.length) {
    await supabase.from('internship_documents').delete().in('id', older.map(d => d.id))
    await supabase.storage.from(BUCKET).remove(older.map(d => d.file_url as string))
  }

  const onedrive = await startCopy()
  const ideaCount = await saveIdeas(supabase, userId, app.id, draft.project_ideas)

  // Read again: he may have typed in Notes while the resume was being written.
  const { data: current } = await supabase.from('internship_applications').select('notes').eq('id', app.id).single()
  const notes = mergeBio(current?.notes ?? null, app.company, draft.bio)
  const { error: appErr } = await supabase
    .from('internship_applications')
    .update({ resume_version: 'tailored', notes })
    .eq('id', app.id)
  if (appErr) throw new Error(appErr.message)
  await supabase.from('internship_activity_events').insert({
    user_id: userId,
    application_id: app.id,
    event_type: 'resume_tailored',
    description: `Tailored ${draft.track} resume created`,
  })

  return {
    document,
    track: draft.track,
    notes,
    posting_copy_url: copyUrl,
    onedrive,
    ideas: ideaCount,
    ...report,
    trimmed,
    eligibility_flags: check?.eligibility_flags ?? app.eligibility_flags,
    eligibility_checked_at: check?.eligibility_checked_at ?? app.eligibility_checked_at,
  }
}
