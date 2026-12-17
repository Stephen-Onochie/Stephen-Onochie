import { NextResponse } from 'next/server'
import { NO_STORE, errorJson, requireOwner } from '@/lib/auth/owner'
import { HomeError, activate, cleanHomeUrl, listDevices, readHomeConfig, saveHomeConfig } from '@/lib/dorm/home'

export const dynamic = 'force-dynamic'

export async function GET() {
  const owner = await requireOwner()
  if (typeof owner !== 'string') return owner
  try {
    const config = await readHomeConfig()
    if (!config) return NextResponse.json({ connected: false, devices: [] }, { headers: NO_STORE })
    return NextResponse.json({ connected: true, devices: await listDevices(config) }, { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}

// Saved only after it has been used successfully, so a bad paste never replaces
// a working connection.
export async function PUT(req: Request) {
  const owner = await requireOwner()
  if (typeof owner !== 'string') return owner
  try {
    const body = (await req.json().catch(() => ({}))) as { url?: string; token?: string }
    const config = { url: cleanHomeUrl(String(body.url ?? '')), token: String(body.token ?? '').trim() }
    if (!config.token) throw new HomeError('Paste a long-lived access token.', 400)
    const devices = await listDevices(config)
    await saveHomeConfig(config)
    return NextResponse.json({ connected: true, devices }, { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}

export async function POST(req: Request) {
  const owner = await requireOwner()
  if (typeof owner !== 'string') return owner
  try {
    const body = (await req.json().catch(() => ({}))) as { id?: string }
    const config = await readHomeConfig()
    if (!config) throw new HomeError('Home Assistant isn’t connected yet.', 409)
    await activate(config, String(body.id ?? ''))
    return NextResponse.json({ ok: true }, { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
