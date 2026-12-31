import { NextResponse } from 'next/server'
import { NO_STORE, errorJson, ownerSession } from '@/lib/auth/owner'
import { sortBatch } from '@/lib/finance/sort-batch'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

// The page calls this until nothing is left.
export async function POST() {
  const auth = await ownerSession()
  if (!auth.ok) return auth.response
  try {
    return NextResponse.json(await sortBatch(auth.supabase, auth.user.id), { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
