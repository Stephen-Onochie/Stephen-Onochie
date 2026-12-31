import { NextResponse } from 'next/server'
import { z } from 'zod/v4'
import { NO_STORE, errorJson, ownerSession } from '@/lib/auth/owner'
import { plaid } from '@/lib/finance/plaid'
import { tokenFor } from '@/lib/finance/sync'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

const bodySchema = z.union([z.object({ kind: z.enum(['bank', 'investment']) }), z.object({ connection: z.uuid() })])

// A short-lived token that opens Plaid's window: for a new bank, or to sign in
// again at one that's already connected. Only read-only products are requested.
export async function POST(request: Request) {
  const auth = await ownerSession()
  if (!auth.ok) return auth.response
  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Pick what to connect' }, { status: 400 })
  try {
    const base = { client_name: 'Stephen Onochie Finance', language: 'en', country_codes: ['US'], user: { client_user_id: auth.user.id } }
    let request_body: Record<string, unknown>
    if ('connection' in parsed.data) {
      const db = createAdminClient()
      const { data } = await db.from('finance_connections').select('secret_id').eq('id', parsed.data.connection).eq('user_id', auth.user.id).neq('status', 'removed').maybeSingle()
      if (!data) return NextResponse.json({ error: 'That bank isn’t connected' }, { status: 404 })
      request_body = { ...base, access_token: await tokenFor(db, data) }
    } else if (parsed.data.kind === 'investment') {
      request_body = { ...base, products: ['investments'], optional_products: ['transactions'], transactions: { days_requested: 180 } }
    } else {
      request_body = { ...base, products: ['transactions'], optional_products: ['liabilities'], transactions: { days_requested: 180 } }
    }
    const { link_token } = await plaid<{ link_token: string }>('/link/token/create', request_body)
    return NextResponse.json({ link_token }, { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
