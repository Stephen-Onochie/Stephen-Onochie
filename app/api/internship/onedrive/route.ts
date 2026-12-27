import { NextResponse } from 'next/server'
import { NO_STORE, errorJson, requireOwner } from '@/lib/auth/owner'
import { looksLikeTaskToken, onedriveStatus, saveTaskToken, startCopy } from '@/lib/internship/onedrive'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function GET() {
  const userId = await requireOwner()
  if (typeof userId !== 'string') return userId
  try {
    return NextResponse.json(await onedriveStatus(), { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}

// Saves the task's token once it has proved it can start the task.
export async function PUT(request: Request) {
  const userId = await requireOwner()
  if (typeof userId !== 'string') return userId
  const body = await request.json().catch(() => null)
  const token = typeof body?.token === 'string' ? body.token.trim() : ''
  if (!looksLikeTaskToken(token)) {
    return NextResponse.json({ error: 'That is not a task token. It starts with sk-ant-oat01-.' }, { status: 400, headers: NO_STORE })
  }
  try {
    if ((await startCopy(token)) !== 'sent') {
      return NextResponse.json(
        { error: 'Claude refused that token. Make sure it was generated on the "Tailored resume to OneDrive" task.' },
        { status: 400, headers: NO_STORE }
      )
    }
    await saveTaskToken(token)
    return NextResponse.json(await onedriveStatus(), { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
