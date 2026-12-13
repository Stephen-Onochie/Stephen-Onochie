import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

// Middleware only guards /apps pages, so every compute-node API route checks
// the owner itself.
export async function requireOwner(): Promise<string | NextResponse> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const allowedEmail = process.env.ALLOWED_EMAIL
  if (allowedEmail && user.email !== allowedEmail) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }
  return user.id
}

export const NO_STORE = { 'Cache-Control': 'private, no-store' }

export function errorJson(e: unknown, fallbackStatus = 500) {
  const status = typeof e === 'object' && e && 'status' in e ? Number((e as { status: number }).status) : fallbackStatus
  const message = e instanceof Error ? e.message : String(e)
  return NextResponse.json({ error: message }, { status, headers: NO_STORE })
}
