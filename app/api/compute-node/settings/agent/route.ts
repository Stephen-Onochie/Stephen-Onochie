import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { NO_STORE, errorJson, requireOwner } from '@/lib/compute-node/owner'
import { agentConfig, generateAgentKey, normalizeHost } from '@/lib/compute-node/agent'

export const dynamic = 'force-dynamic'

// Register a PC (or rotate its key). Only the hash is stored, so the key and
// the config file it goes in are returned once.
export async function POST(req: Request) {
  const owner = await requireOwner()
  if (typeof owner !== 'string') return owner
  let body: { host_name?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400, headers: NO_STORE })
  }
  const host = normalizeHost(body.host_name)
  if (!host) {
    return NextResponse.json({ error: 'Host name must be letters, digits and dashes.' }, { status: 400, headers: NO_STORE })
  }
  const { key, hash, hint } = generateAgentKey()
  const { error } = await createAdminClient()
    .from('compute_node_agents')
    .upsert(
      { host_name: host, user_id: owner, key_hash: hash, key_hint: hint, key_created_at: new Date().toISOString(), enabled: true },
      { onConflict: 'host_name' }
    )
  if (error) return errorJson(new Error(error.message))
  return NextResponse.json({ host_name: host, key, config: agentConfig(host, key) }, { headers: NO_STORE })
}

export async function DELETE(req: Request) {
  const owner = await requireOwner()
  if (typeof owner !== 'string') return owner
  const host = normalizeHost(new URL(req.url).searchParams.get('host'))
  if (!host) return NextResponse.json({ error: 'Missing host' }, { status: 400, headers: NO_STORE })
  const { error } = await createAdminClient()
    .from('compute_node_agents')
    .delete()
    .eq('host_name', host)
    .eq('user_id', owner)
  if (error) return errorJson(new Error(error.message))
  return NextResponse.json({ ok: true }, { headers: NO_STORE })
}
