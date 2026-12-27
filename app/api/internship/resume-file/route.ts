import { NextResponse } from 'next/server'
import { NO_STORE } from '@/lib/auth/owner'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

// Hands one tailored resume to the task that copies it to OneDrive, which has
// no session here. The random token opens that one file only, and stops working
// when the task marks the copy done (sync_token set to null).
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get('t') ?? ''
  const notFound = NextResponse.json({ error: 'Not found' }, { status: 404, headers: NO_STORE })
  if (!UUID.test(token)) return notFound

  const admin = createAdminClient()
  const { data: doc } = await admin
    .from('internship_documents')
    .select('file_url')
    .eq('sync_token', token)
    .maybeSingle()
  if (!doc?.file_url) return notFound
  const { data: file } = await admin.storage.from('internship-docs').download(doc.file_url)
  if (!file) return notFound
  return new NextResponse(await file.arrayBuffer(), {
    headers: { ...NO_STORE, 'Content-Type': file.type || 'application/octet-stream', 'X-Robots-Tag': 'noindex' },
  })
}
