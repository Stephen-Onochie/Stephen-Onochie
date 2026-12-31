import { createHash, randomBytes } from 'crypto'
import { NextResponse } from 'next/server'
import { rateLimited } from '@/lib/net/rate-limit'
import { createAdminClient } from '@/lib/supabase/admin'
import { UUID_RE } from '@/lib/wishlist/items'

const hash = (token: string) => createHash('sha256').update(token).digest('hex')

// Public, unauthenticated: family members tap "I bought this" on /wishlist.
// Nothing identifying is stored; the raw undo token only ever lives in the
// buyer's localStorage.
export async function POST(request: Request) {
  const payload = await request.json().catch(() => null)
  const itemId = payload?.itemId
  if (typeof itemId !== 'string' || !UUID_RE.test(itemId)) {
    return NextResponse.json({ error: 'Unknown item' }, { status: 400 })
  }

  const db = createAdminClient()
  if (await rateLimited(db, request, 'wishlist-claim', 20, 600)) {
    return NextResponse.json({ error: 'Too many tries. Wait a few minutes.' }, { status: 429 })
  }

  if (payload?.action === 'undo') {
    const token = typeof payload?.token === 'string' ? payload.token : ''
    if (!token) return NextResponse.json({ error: 'Missing token' }, { status: 400 })
    const { data, error } = await db
      .from('wishlist_claims')
      .delete()
      .eq('item_id', itemId)
      .eq('undo_hash', hash(token))
      .select('item_id')
    if (error) return NextResponse.json({ error: 'Could not undo' }, { status: 500 })
    if (!data?.length) return NextResponse.json({ error: 'Not yours to undo' }, { status: 403 })
    return NextResponse.json({ claimed: false })
  }

  const token = randomBytes(24).toString('hex')
  const { error } = await db.from('wishlist_claims').insert({ item_id: itemId, undo_hash: hash(token) })
  if (error?.code === '23505') {
    return NextResponse.json({ error: 'Someone already got this one' }, { status: 409 })
  }
  // The item was removed from the list after this page loaded.
  if (error?.code === '23503') {
    return NextResponse.json({ error: 'That gift is no longer on the list. Refresh to see the latest.' }, { status: 410 })
  }
  if (error) return NextResponse.json({ error: 'Could not save' }, { status: 500 })
  return NextResponse.json({ claimed: true, token })
}
