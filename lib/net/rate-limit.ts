import { createHmac } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * True when this caller has used up its allowance for a public route. The
 * address is only stored as a keyed hash that expires with the window. If the
 * counter itself fails, the visitor is let through.
 */
export async function rateLimited(
  db: SupabaseClient,
  request: Request,
  scope: string,
  limit: number,
  windowSeconds: number
): Promise<boolean> {
  const ip = request.headers.get('x-vercel-forwarded-for') ?? request.headers.get('x-real-ip') ?? 'unknown'
  const id = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').update(`${scope}|${ip}`).digest('hex')
  const { data, error } = await db.rpc('hit_rate_limit', {
    p_key: `${scope}:${id.slice(0, 32)}`,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  })
  return !error && data === false
}
