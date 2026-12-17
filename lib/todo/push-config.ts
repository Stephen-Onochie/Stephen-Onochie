import { randomBytes } from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { generateVAPIDKeys } from 'web-push'

// Server only. The reminder keys live in Supabase Vault, reachable through
// service-role functions (supabase/migrations/20261217120000_os_links.sql).
export interface PushConfig {
  publicKey: string
  privateKey: string
  cronSecret: string
}

export async function pushConfig(db: SupabaseClient): Promise<PushConfig | null> {
  const { data, error } = await db.rpc('todo_push_config').maybeSingle()
  if (error) throw new Error(error.message)
  const row = data as { public_key: string | null; private_key: string | null; cron_secret: string | null } | null
  if (!row?.public_key || !row.private_key || !row.cron_secret) return null
  return { publicKey: row.public_key, privateKey: row.private_key, cronSecret: row.cron_secret }
}

// Creates the keys on first use and makes sure the sender is scheduled. The
// database keeps existing keys, so two browsers racing end up with one pair.
export async function ensurePushConfig(db: SupabaseClient): Promise<PushConfig> {
  const keys = generateVAPIDKeys()
  const { error } = await db.rpc('todo_push_setup', {
    p_public: keys.publicKey,
    p_private: keys.privateKey,
    p_cron_secret: randomBytes(32).toString('base64url'),
  })
  if (error) throw new Error(error.message)
  const config = await pushConfig(db)
  if (!config) throw new Error('Reminder keys could not be read back')
  return config
}
