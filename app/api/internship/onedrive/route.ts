import { NextResponse } from 'next/server'
import { NO_STORE, errorJson, requireOwner } from '@/lib/auth/owner'
import { looksLikeTaskToken, onedriveStatus, readTaskId, saveConnection, startCopy } from '@/lib/internship/onedrive'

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
  const taskId = readTaskId(typeof body?.url === 'string' ? body.url.trim() : '')
  if (!taskId) {
    return NextResponse.json({ error: 'That is not a task address. It has a part that starts with trig_.' }, { status: 400, headers: NO_STORE })
  }
  if (!looksLikeTaskToken(token)) {
    return NextResponse.json({ error: 'That is not a task token. It starts with sk-ant-oat01-.' }, { status: 400, headers: NO_STORE })
  }
  try {
    if ((await startCopy({ taskId, token })) !== 'sent') {
      return NextResponse.json(
        { error: 'Claude refused that. Make sure the Fire URL and the token come from the same task, and that the task is not paused.' },
        { status: 400, headers: NO_STORE }
      )
    }
    await saveConnection({ taskId, token })
    return NextResponse.json(await onedriveStatus(), { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
