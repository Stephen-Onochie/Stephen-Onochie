import { NextResponse } from 'next/server'
import { getVaultGraph } from '@/lib/compute-node/vault'
import { NO_STORE, errorJson, requireOwner } from '@/lib/compute-node/owner'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET() {
  const owner = await requireOwner()
  if (typeof owner !== 'string') return owner
  try {
    return NextResponse.json(await getVaultGraph(), { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
