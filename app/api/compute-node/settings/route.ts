import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NO_STORE, errorJson, requireOwner } from '@/lib/compute-node/owner'
import { clearVaultToken, looksLikeGithubToken, saveVaultToken, vaultTokenStatus } from '@/lib/compute-node/token'
import { testVaultToken } from '@/lib/compute-node/vault'

export const dynamic = 'force-dynamic'

async function readState(userId: string) {
  const { data, error } = await createAdminClient()
    .from('compute_node_agents')
    .select('host_name, key_hint, key_created_at, enabled')
    .eq('user_id', userId)
    .order('host_name')
  if (error) throw new Error(error.message)
  return { token: await vaultTokenStatus(), agents: data ?? [] }
}

export async function GET() {
  const owner = await requireOwner()
  if (typeof owner !== 'string') return owner
  try {
    return NextResponse.json(await readState(owner), { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}

// Save the GitHub vault token. It's tested against the repo first so a bad
// paste never replaces a working token.
export async function PUT(req: Request) {
  const owner = await requireOwner()
  if (typeof owner !== 'string') return owner
  let body: { token?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400, headers: NO_STORE })
  }
  const token = String(body.token ?? '').trim()
  if (!looksLikeGithubToken(token)) {
    return NextResponse.json(
      { error: 'That doesn’t look like a GitHub token (expected github_pat_… or ghp_…).' },
      { status: 400, headers: NO_STORE }
    )
  }
  try {
    const test = await testVaultToken(token)
    await saveVaultToken(token)
    return NextResponse.json({ ...(await readState(owner)), test }, { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}

export async function DELETE() {
  const owner = await requireOwner()
  if (typeof owner !== 'string') return owner
  try {
    await clearVaultToken()
    return NextResponse.json(await readState(owner), { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
