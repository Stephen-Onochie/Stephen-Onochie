import { NextResponse } from 'next/server'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { isOwner, needsSecondFactor } from '@/lib/auth/access'

export type OwnerSession =
  | { ok: true; supabase: SupabaseClient; user: User }
  | { ok: false; response: NextResponse }

const deny = (status: number, error = 'Unauthorized'): OwnerSession => ({
  ok: false,
  response: NextResponse.json({ error }, { status }),
})

// Middleware only guards /apps pages, so every owner-only API route checks
// the owner itself. This is the one place that decides.
export async function ownerSession(): Promise<OwnerSession> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return deny(401)
  if (!isOwner(user)) return deny(403)
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (needsSecondFactor(user, session?.access_token)) return deny(403, 'Two-factor code required')
  return { ok: true, supabase, user }
}

export async function requireOwner(): Promise<string | NextResponse> {
  const auth = await ownerSession()
  return auth.ok ? auth.user.id : auth.response
}

export const NO_STORE = { 'Cache-Control': 'private, no-store' }

export function errorJson(e: unknown, fallbackStatus = 500) {
  const status = typeof e === 'object' && e && 'status' in e ? Number((e as { status: number }).status) : fallbackStatus
  const message = e instanceof Error ? e.message : String(e)
  return NextResponse.json({ error: message }, { status, headers: NO_STORE })
}
