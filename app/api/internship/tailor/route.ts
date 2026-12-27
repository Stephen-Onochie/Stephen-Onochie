import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { NO_STORE, errorJson, requireOwner } from '@/lib/auth/owner'
import { createClient } from '@/lib/supabase/server'
import { missingFromAboutMe, parseAboutMe } from '@/lib/internship/about-me'
import { fetchPostingText, savePosting } from '@/lib/internship/posting'
import { MIN_POSTING_CHARS } from '@/lib/internship/posting-text'
import { trackOf } from '@/lib/internship/queue'
import { assembleResume, countPdfPages, estimateLines, fitToPage, resumeFileName } from '@/lib/internship/resume'
import { buildResumeDocx } from '@/lib/internship/resume-docx'
import { draftResume } from '@/lib/internship/tailor'
import { convertDocxToPdf, docxConversionConfigured } from '@/lib/site-settings/convert'
import type { Application, TailorResult } from '@/types/internship'

export const dynamic = 'force-dynamic'
export const maxDuration = 180

const BUCKET = 'internship-docs'
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

function problem(error: string, status: number, code?: string) {
  return NextResponse.json({ error, code }, { status, headers: NO_STORE })
}

export async function POST(request: Request) {
  const userId = await requireOwner()
  if (typeof userId !== 'string') return userId

  const body = await request.json().catch(() => null)
  const applicationId = typeof body?.application_id === 'string' ? body.application_id : ''
  const pasted = typeof body?.posting_text === 'string' ? body.posting_text.trim().slice(0, 20_000) : ''

  try {
    const supabase = await createClient()
    const [{ data: app }, { data: profile }, { data: settings }, { data: saved }, { data: areas }] = await Promise.all([
      supabase.from('internship_applications').select('*').eq('id', applicationId).maybeSingle<Application>(),
      supabase.from('internship_profile').select('content').maybeSingle(),
      supabase.from('internship_settings').select('resume_gpa_line').maybeSingle(),
      supabase.from('internship_postings').select('content').eq('application_id', applicationId).maybeSingle(),
      supabase.from('internship_focus_areas').select('id, name'),
    ])
    if (!app) return problem('That card no longer exists', 404)

    const about = parseAboutMe(profile?.content ?? '')
    const missing = missingFromAboutMe(about)
    if (missing.length) return problem(`Fill in About Me first. Missing: ${missing.join(', ')}.`, 400, 'about_me')

    if (pasted && pasted.length < MIN_POSTING_CHARS) return problem('Paste the whole job description, not just a line or two.', 400, 'posting')
    let posting = pasted || saved?.content || ''
    if (!posting && app.job_url) posting = (await fetchPostingText(app.job_url)) ?? ''
    if (!posting) return problem("This site won't let the tracker read the posting. Paste the job description below.", 422, 'posting')
    const check = pasted || !saved ? await savePosting(supabase, userId, app.id, posting, !!pasted) : null

    const salesAreas = new Set((areas ?? []).filter(a => /sales/i.test(a.name)).map(a => a.id as string))
    const track = body?.track === 'sales' || body?.track === 'engineering' ? body.track : trackOf(app, salesAreas)

    const draft = await draftResume({ about, track, company: app.company, roleTitle: app.role_title, posting })
    const { resume: full, report } = assembleResume(about, draft, track, settings?.resume_gpa_line ?? '')
    if (!full.entries.length || !full.skills.length) {
      return problem('Nothing in the draft could be traced back to About Me, so no resume was saved. Try again, or add more facts there.', 502)
    }

    let fitted = fitToPage(full)
    let docx = await buildResumeDocx(fitted.resume)
    let pdf: Buffer | null = null
    if (docxConversionConfigured()) {
      try {
        const toPdf = (file: Buffer) => convertDocxToPdf(new Uint8Array(file).buffer, 'resume.docx')
        pdf = await toPdf(docx)
        // The line count is an estimate; the PDF is the truth.
        if (countPdfPages(pdf) > 1) {
          fitted = fitToPage(full, estimateLines(fitted.resume) - 3)
          docx = await buildResumeDocx(fitted.resume)
          pdf = await toPdf(docx)
        }
      } catch {
        // The Word file is the deliverable; the OneDrive copy step can still make a PDF.
        pdf = null
      }
    }

    const folder = `${userId}/${app.id}/tailored`
    const { data: older } = await supabase
      .from('internship_documents')
      .select('id, file_url')
      .eq('application_id', app.id)
      .like('file_url', `${folder}/%`)

    const stamp = Date.now()
    const files = [
      { ext: 'docx' as const, data: docx, type: DOCX_MIME },
      ...(pdf ? [{ ext: 'pdf' as const, data: pdf, type: 'application/pdf' }] : []),
    ]
    const rows = []
    for (const f of files) {
      const label = resumeFileName(app.company, app.role_title, f.ext)
      const path = `${folder}/${stamp}.${f.ext}`
      const { error } = await supabase.storage.from(BUCKET).upload(path, f.data, { contentType: f.type })
      if (error) throw error
      rows.push({ user_id: userId, application_id: app.id, label, file_url: path, type: 'resume', sync_token: randomUUID() })
    }
    const { data: documents, error: docErr } = await supabase.from('internship_documents').insert(rows).select('*')
    if (docErr) throw new Error(docErr.message)

    if (older?.length) {
      await supabase.from('internship_documents').delete().in('id', older.map(d => d.id))
      await supabase.storage.from(BUCKET).remove(older.map(d => d.file_url as string))
    }

    const { error: appErr } = await supabase
      .from('internship_applications')
      .update({ resume_version: 'tailored' })
      .eq('id', app.id)
    if (appErr) throw new Error(appErr.message)
    await supabase.from('internship_activity_events').insert({
      user_id: userId,
      application_id: app.id,
      event_type: 'resume_tailored',
      description: `Tailored ${track} resume created`,
    })

    const result: TailorResult = {
      documents: documents ?? [],
      track,
      pages: pdf ? countPdfPages(pdf) : null,
      ...report,
      trimmed: fitted.trimmed,
      eligibility_flags: check?.eligibility_flags ?? app.eligibility_flags,
      eligibility_checked_at: check?.eligibility_checked_at ?? app.eligibility_checked_at,
    }
    return NextResponse.json(result, { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
