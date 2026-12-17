import { NextResponse } from 'next/server'
import { NO_STORE, errorJson, requireOwner } from '@/lib/auth/owner'
import { createAdminClient } from '@/lib/supabase/admin'
import { ensurePushConfig } from '@/lib/todo/push-config'

export const dynamic = 'force-dynamic'

// Turns the reminder service on and hands the browser the public key it
// subscribes with.
export async function POST() {
  const owner = await requireOwner()
  if (typeof owner !== 'string') return owner
  try {
    const { publicKey } = await ensurePushConfig(createAdminClient())
    return NextResponse.json({ publicKey }, { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
