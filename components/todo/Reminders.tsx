'use client'

import { useEffect, useState } from 'react'
import { Bell } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { notify } from '@/lib/notices'
import { getNotificationSupport, scheduleDueReminders } from '@/lib/todo/notifications'
import { pushSubscribed, pushSupported, subscribePush } from '@/lib/todo/push'
import type { Todo } from '@/types/todo'

// Offers closed-tab reminders until this browser has them. Where push isn't
// possible but notifications are allowed, the open tab keeps time instead.
export default function Reminders({ todos }: { todos: Todo[] }) {
  const [state, setState] = useState<'checking' | 'on' | 'off' | 'blocked' | 'unsupported'>('checking')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const permission = getNotificationSupport()
    if (permission === 'denied') setState('blocked')
    else if (!pushSupported()) setState('unsupported')
    else pushSubscribed().then(on => setState(on ? 'on' : 'off'), () => setState('off'))
  }, [])

  useEffect(() => {
    if (state === 'off' || state === 'unsupported') return scheduleDueReminders(todos)
  }, [state, todos])

  if (state !== 'off') return null

  async function turnOn() {
    setBusy(true)
    try {
      const on = await subscribePush(createClient())
      setState(on ? 'on' : getNotificationSupport() === 'denied' ? 'blocked' : 'off')
      if (on) notify({ kind: 'info', message: 'Reminders are on for this device. Tasks with a time will notify you.' })
    } catch (e) {
      console.error('turning on reminders failed', e)
      notify({ kind: 'error', message: "Reminders couldn't be turned on. Try again." }, 8000)
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      onClick={() => void turnOn()}
      disabled={busy}
      className="td-focus mt-6 flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-[14px] disabled:opacity-60"
      style={{ color: 'var(--iven-soft)' }}
    >
      <Bell size={16} aria-hidden /> {busy ? 'Turning on…' : 'Turn on reminders for this device'}
    </button>
  )
}
