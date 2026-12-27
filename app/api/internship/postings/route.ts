import { NextResponse } from 'next/server'
import { NO_STORE, errorJson, requireOwner } from '@/lib/auth/owner'
import { createClient } from '@/lib/supabase/server'
import { checkPostings } from '@/lib/internship/posting'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Owner-only: reads a few postings and stores who may apply to each.
export async function POST(request: Request) {
  const userId = await requireOwner()
  if (typeof userId !== 'string') return userId
  const body = await request.json().catch(() => null)
  const ids = Array.isArray(body?.ids) ? body.ids.filter((id: unknown): id is string => typeof id === 'string').slice(0, 12) : []
  if (!ids.length) return NextResponse.json({ checked: [] }, { headers: NO_STORE })
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.from('internship_applications').select('id, job_url').in('id', ids)
    if (error) throw new Error(error.message)
    return NextResponse.json({ checked: await checkPostings(supabase, userId, data ?? []) }, { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
