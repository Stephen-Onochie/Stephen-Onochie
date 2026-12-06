import { NextResponse } from 'next/server'
import { sendNotification, setVapidDetails } from 'web-push'
import { createAdminClient } from '@/lib/supabase/admin'
import { todoUserId } from '@/lib/todo/admin'
import { formatDue, isEndOfDay } from '@/lib/todo/dates'
import type { Todo } from '@/types/todo'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

// How far back a missed due time still earns a reminder. Covers a scheduler
// outage without replaying old tasks.
const LOOKBACK_MS = 6 * 3600_000
const BATCH = 25

// Sends a Web Push for each open task that has come due and has not been
// reminded for its current due time. Meant to be called every few minutes by a
// scheduler with Authorization: Bearer <CRON_SECRET>; see
// scripts/todo-reminders-setup.md. Safe to call as often as you like.
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret || request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  if (!publicKey || !privateKey) {
    return NextResponse.json({ error: 'VAPID keys not configured' }, { status: 500 })
  }
  setVapidDetails(process.env.VAPID_SUBJECT || 'https://www.stephenonochie.com', publicKey, privateKey)

  const db = createAdminClient()
  const userId = todoUserId()
  const now = new Date()

  const { data: subRows, error: subErr } = await db
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', userId)
  if (subErr) return NextResponse.json({ error: subErr.message }, { status: 500 })
  const subs = (subRows as { id: string; endpoint: string; p256dh: string; auth: string }[]) ?? []
  if (!subs.length) return NextResponse.json({ sent: 0, reason: 'no subscriptions' })

  const { data: taskRows, error: taskErr } = await db
    .from('todos')
    .select('*')
    .eq('user_id', userId)
    .eq('completed', false)
    .lte('due_at', now.toISOString())
    .gte('due_at', new Date(now.getTime() - LOOKBACK_MS).toISOString())
    .order('due_at', { ascending: true })
    .limit(200)
  if (taskErr) return NextResponse.json({ error: taskErr.message }, { status: 500 })

  // Date-only tasks are stored as due 23:59; a midnight ping for those is noise.
  const due = ((taskRows as (Todo & { reminded_at: string | null })[]) ?? [])
    .filter(t => t.due_at && (!t.reminded_at || t.reminded_at < t.due_at) && !isEndOfDay(new Date(t.due_at)))
    .slice(0, BATCH)

  const dead = new Set<string>()
  let sent = 0
  for (const task of due) {
    const payload = JSON.stringify({
      title: 'Todo due',
      body: `${task.title} · ${formatDue(task.due_at!, now)}`,
      tag: `todo-${task.id}`,
      url: '/apps/todo',
    })
    const results = await Promise.allSettled(
      subs
        .filter(s => !dead.has(s.id))
        .map(s =>
          sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload).catch(e => {
            // The browser dropped this subscription; stop sending to it.
            if (e?.statusCode === 404 || e?.statusCode === 410) dead.add(s.id)
            throw e
          })
        )
    )
    // Stamp only when a device took it, so a transient push outage retries.
    if (results.some(r => r.status === 'fulfilled')) {
      sent++
      await db.from('todos').update({ reminded_at: now.toISOString() }).eq('id', task.id).eq('user_id', userId)
    }
  }

  if (dead.size) await db.from('push_subscriptions').delete().in('id', Array.from(dead)).eq('user_id', userId)

  return NextResponse.json({ due: due.length, sent, removed_subscriptions: dead.size })
}
