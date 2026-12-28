import { createAdminClient } from '@/lib/supabase/admin'

// Resumes reach OneDrive through a Claude task that already has his Microsoft
// connection; the site only starts it. The token can start that one task and
// nothing else. Vault holds "<task id> <token>", since a token only works with
// the task it was made on.
type Connection = { taskId: string; token: string }

// Only the id is kept from what he pastes, so the token can never be sent to another host.
export function readTaskId(pasted: string): string | null {
  return pasted.match(/(?:^|\/)(trig_[A-Za-z0-9]{10,64})(?=$|[/?#])/)?.[1] ?? null
}

export function looksLikeTaskToken(token: string): boolean {
  return /^sk-ant-oat01-[\w-]{20,}$/.test(token)
}

async function readConnection(): Promise<(Connection & { hint: string | null; saved_at: string | null }) | null> {
  const { data, error } = await createAdminClient().rpc('internship_onedrive_token_get')
  if (error) throw new Error(error.message)
  const row = Array.isArray(data) ? data[0] : data
  const [taskId, token] = String(row?.token ?? '').split(' ')
  return taskId && token ? { taskId, token, hint: row.hint ?? null, saved_at: row.saved_at ?? null } : null
}

export async function onedriveStatus(): Promise<{ connected: boolean; hint: string | null; saved_at: string | null }> {
  const row = await readConnection()
  return { connected: !!row, hint: row?.hint ?? null, saved_at: row?.saved_at ?? null }
}

export async function saveConnection({ taskId, token }: Connection): Promise<void> {
  const { error } = await createAdminClient().rpc('internship_onedrive_token_set', { p_token: `${taskId} ${token}` })
  if (error) throw new Error(error.message)
}

export async function startCopy(connection?: Connection): Promise<'sent' | 'not_connected' | 'failed'> {
  try {
    const task = connection ?? (await readConnection())
    if (!task) return 'not_connected'
    const res = await fetch(`https://api.anthropic.com/v1/claude_code/routines/${task.taskId}/fire`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${task.token}`, 'anthropic-version': '2026-10-21', 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'A tailored resume is ready to copy.' }),
      signal: AbortSignal.timeout(15_000),
    })
    return res.ok ? 'sent' : 'failed'
  } catch {
    return 'failed'
  }
}
