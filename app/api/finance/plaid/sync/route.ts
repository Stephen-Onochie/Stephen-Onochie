import { NextResponse } from 'next/server'
import { z } from 'zod/v4'
import { NO_STORE, errorJson, ownerSession } from '@/lib/auth/owner'
import { syncAll, syncConnection } from '@/lib/finance/sync'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

const bodySchema = z.object({ connection: z.uuid().optional() })

export async function POST(request: Request) {
  const auth = await ownerSession()
  if (!auth.ok) return auth.response
  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})))
  if (!parsed.success) return NextResponse.json({ error: 'That bank could not be read' }, { status: 400 })
  try {
    const db = createAdminClient()
    const results = parsed.data.connection ? [await syncConnection(db, auth.user.id, parsed.data.connection)] : await syncAll(db, auth.user.id)
    return NextResponse.json({ results }, { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
