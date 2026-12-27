import { NextResponse } from 'next/server'
import { NO_STORE } from '@/lib/auth/owner'
import { authorizeIngest } from '@/lib/internship/automation'

export const dynamic = 'force-dynamic'

// The About Me page as Markdown, for scheduled Claude tasks holding the tracker key.
export async function GET(request: Request) {
  const auth = await authorizeIngest(request)
  if (!auth.ok) return auth.response
  const { data, error } = await auth.supabase
    .from('internship_profile')
    .select('content')
    .eq('user_id', auth.userId)
    .maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE })
  return new NextResponse(data?.content ?? '', {
    headers: { ...NO_STORE, 'Content-Type': 'text/markdown; charset=utf-8' },
  })
}
