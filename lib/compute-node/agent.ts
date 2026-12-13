import { createHash, randomBytes } from 'crypto'

export function hashAgentKey(key: string): string {
  return createHash('sha256').update(key, 'utf8').digest('hex')
}

export function generateAgentKey(): { key: string; hash: string; hint: string } {
  const key = `cnk_${randomBytes(32).toString('base64url')}`
  return { key, hash: hashAgentKey(key), hint: key.slice(-4) }
}

export function normalizeHost(raw: unknown): string | null {
  const host = String(raw ?? '').trim().toUpperCase()
  return /^[A-Z0-9][A-Z0-9-]{0,62}$/.test(host) ? host : null
}

export function agentConfig(host: string, key: string) {
  return {
    supabase_url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    anon_key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    host_name: host,
    agent_key: key,
    interval_seconds: 10,
  }
}
