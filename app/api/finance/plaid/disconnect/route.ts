import { NextResponse } from 'next/server'
import { z } from 'zod/v4'
import { NO_STORE, errorJson, ownerSession } from '@/lib/auth/owner'
import { plaid, PlaidError } from '@/lib/finance/plaid'
import { tokenFor } from '@/lib/finance/sync'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

const bodySchema = z.object({ connection: z.uuid() })

// Ends Plaid's access and deletes the key. The row stays, marked removed,
// because the free plan's 10 slots never come back.
export async function POST(request: Request) {
  const auth = await ownerSession()
  if (!auth.ok) return auth.response
  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'That bank could not be read' }, { status: 400 })
  try {
    const db = createAdminClient()
    const { data } = await db.from('finance_connections').select('id, secret_id').eq('id', parsed.data.connection).eq('user_id', auth.user.id).neq('status', 'removed').maybeSingle()
    if (!data) return NextResponse.json({ error: 'That bank isn’t connected' }, { status: 404 })
    try {
      await plaid('/item/remove', { access_token: await tokenFor(db, data) })
    } catch (e) {
      if (!(e instanceof PlaidError && /ITEM_NOT_FOUND|INVALID_ACCESS_TOKEN/.test(e.code))) throw e
    }
    if (data.secret_id) await db.rpc('finance_token_drop', { p_secret: data.secret_id })
    const { error } = await db.from('finance_connections').update({ status: 'removed', secret_id: null, cursor: null, error: null }).eq('id', data.id)
    if (error) throw error
    return NextResponse.json({ ok: true }, { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
