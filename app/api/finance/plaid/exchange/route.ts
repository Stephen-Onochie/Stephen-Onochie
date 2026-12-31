import { NextResponse } from 'next/server'
import { z } from 'zod/v4'
import { NO_STORE, errorJson, ownerSession } from '@/lib/auth/owner'
import { plaid } from '@/lib/finance/plaid'
import { syncConnection } from '@/lib/finance/sync'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

const bodySchema = z.object({
  public_token: z.string().min(10).max(300),
  kind: z.enum(['bank', 'investment']),
  institution: z.string().trim().min(1).max(120),
  institution_id: z.string().max(100),
})

// Trades Plaid's one-time token for the lasting one, keeps that in the vault,
// and runs the first sync.
export async function POST(request: Request) {
  const auth = await ownerSession()
  if (!auth.ok) return auth.response
  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Plaid’s answer could not be read' }, { status: 400 })
  const { public_token, ...bank } = parsed.data
  const db = createAdminClient()
  try {
    const { access_token, item_id } = await plaid<{ access_token: string; item_id: string }>('/item/public_token/exchange', { public_token })
    const saved = await db.rpc('finance_token_save', { p_token: access_token })
    if (saved.error) {
      // Without the key this connection could never be used, so let go of it.
      await plaid('/item/remove', { access_token }).catch(() => {})
      throw saved.error
    }
    const { data, error } = await db.from('finance_connections').insert({ user_id: auth.user.id, item_id, secret_id: saved.data, ...bank }).select('id').single()
    if (error) throw error
    return NextResponse.json({ id: data.id, ...(await syncConnection(db, auth.user.id, data.id)) }, { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
