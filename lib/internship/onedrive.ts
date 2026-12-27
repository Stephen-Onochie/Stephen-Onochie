import { createAdminClient } from '@/lib/supabase/admin'

// Resumes reach OneDrive through a Claude task that already has his Microsoft
// connection; the site only starts it. The token can start that one task and
// nothing else, and lives in Supabase Vault.
const TASK_ID = 'trig_01Gi1knBM8hN4u7BcH39Ko7F'
const START_URL = `https://api.anthropic.com/v1/claude_code/routines/${TASK_ID}/fire`

export function looksLikeTaskToken(token: string): boolean {
  return /^sk-ant-oat01-[\w-]{20,}$/.test(token)
}

async function readToken(): Promise<{ token: string; hint: string | null; saved_at: string | null } | null> {
  const { data, error } = await createAdminClient().rpc('internship_onedrive_token_get')
  if (error) throw new Error(error.message)
  const row = Array.isArray(data) ? data[0] : data
  return row?.token ? row : null
}

export async function onedriveStatus(): Promise<{ connected: boolean; hint: string | null; saved_at: string | null }> {
  const row = await readToken()
  return { connected: !!row, hint: row?.hint ?? null, saved_at: row?.saved_at ?? null }
}

export async function saveTaskToken(token: string): Promise<void> {
  const { error } = await createAdminClient().rpc('internship_onedrive_token_set', { p_token: token })
  if (error) throw new Error(error.message)
}

export async function startCopy(token?: string): Promise<'sent' | 'not_connected' | 'failed'> {
  try {
    const key = token ?? (await readToken())?.token
    if (!key) return 'not_connected'
    const res = await fetch(START_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'anthropic-version': '2026-10-21', 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'A tailored resume is ready to copy.' }),
      signal: AbortSignal.timeout(15_000),
    })
    return res.ok ? 'sent' : 'failed'
  } catch {
    return 'failed'
  }
}
