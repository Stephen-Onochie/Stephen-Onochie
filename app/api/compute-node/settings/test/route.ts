import { NextResponse } from 'next/server'
import { NO_STORE, errorJson, requireOwner } from '@/lib/compute-node/owner'
import { resolveVaultToken } from '@/lib/compute-node/token'
import { testVaultToken } from '@/lib/compute-node/vault'

export const dynamic = 'force-dynamic'

export async function POST() {
  const owner = await requireOwner()
  if (typeof owner !== 'string') return owner
  const resolved = await resolveVaultToken()
  if (!resolved) return NextResponse.json({ error: 'No token saved yet.' }, { status: 409, headers: NO_STORE })
  try {
    return NextResponse.json({ ok: true, source: resolved.source, ...(await testVaultToken(resolved.token)) }, { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
