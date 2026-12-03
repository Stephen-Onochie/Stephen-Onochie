import { NextResponse } from 'next/server'
import { authorizeIngest, DEFAULT_PROMPT, INGEST_URL, TARGETS_URL } from '@/lib/internship/automation'

export const dynamic = 'force-dynamic'

// What the Claude routine fetches at the start of every run: the scraper
// prompt as edited in the tracker's Automation tab. The routine itself only
// carries its key and the instruction to follow this.
export async function GET(req: Request) {
  const auth = await authorizeIngest(req)
  if (!auth.ok) return auth.response

  const { data, error } = await auth.supabase
    .from('internship_automation')
    .select('prompt, updated_at')
    .eq('user_id', auth.userId)
    .maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({
    prompt: data?.prompt?.trim() ? data.prompt : DEFAULT_PROMPT,
    prompt_updated_at: data?.prompt ? data.updated_at : null,
    ingest_url: INGEST_URL,
    targets_url: TARGETS_URL,
  })
}
