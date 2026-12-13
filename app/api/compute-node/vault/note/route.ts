import { NextResponse } from 'next/server'
import { getVaultNote } from '@/lib/compute-node/vault'
import { NO_STORE, errorJson, requireOwner } from '@/lib/compute-node/owner'

export const dynamic = 'force-dynamic'

// The path is only ever matched against the repo tree, never put into a URL.
export async function GET(req: Request) {
  const owner = await requireOwner()
  if (typeof owner !== 'string') return owner
  const path = new URL(req.url).searchParams.get('path')
  if (!path) return NextResponse.json({ error: 'Missing path' }, { status: 400, headers: NO_STORE })
  try {
    return NextResponse.json(await getVaultNote(path), { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
