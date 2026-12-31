import type { User } from '@supabase/supabase-js'
import { ownerSession } from '@/lib/auth/owner'

export async function getAuthorizedAppUser(): Promise<User | null> {
  const auth = await ownerSession()
  return auth.ok ? auth.user : null
}
