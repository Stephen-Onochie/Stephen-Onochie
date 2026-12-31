import { NextResponse } from 'next/server'
import { sameSecret } from '@/lib/auth/cron'
import { plaid } from '@/lib/finance/plaid'
import { sortBatch } from '@/lib/finance/sort-batch'
import { syncAll } from '@/lib/finance/sync'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

// pg_cron calls this every four hours with the secret in the vault.
// ?check=1 only confirms that Plaid accepts the keys.
export async function GET(request: Request) {
  const db = createAdminClient()
  const { data: secret } = await db.rpc('finance_cron_secret')
  const auth = request.headers.get('authorization')
  if (![process.env.CRON_SECRET, secret as string | null].some(s => s && sameSecret(auth, `Bearer ${s}`))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    if (new URL(request.url).searchParams.get('check')) {
      await plaid('/institutions/get', { count: 1, offset: 0, country_codes: ['US'] })
      return NextResponse.json({ keys: 'ok' })
    }
    const userId = process.env.HEALTH_USER_ID
    if (!userId) return NextResponse.json({ error: 'HEALTH_USER_ID is not set' }, { status: 500 })
    const results = await syncAll(db, userId)
    // Counts only: this answer is kept in the database's request log.
    const summary = { banks: results.length, added: results.reduce((n, r) => n + r.added, 0), failed: results.filter(r => r.error).length }
    try {
      if (summary.added) await sortBatch(db, userId, ['plaid'])
    } catch (e) {
      console.error('finance sort failed', e instanceof Error ? e.message : e)
    }
    return NextResponse.json(summary)
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Sync failed' }, { status: 500 })
  }
}
