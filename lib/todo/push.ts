import type { SupabaseClient } from '@supabase/supabase-js'

// Browser side of Web Push reminders. Inert unless NEXT_PUBLIC_VAPID_PUBLIC_KEY
// is set; the page then falls back to in-tab timers (lib/todo/notifications.ts).

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY

export function pushConfigured(): boolean {
  return (
    !!VAPID_PUBLIC_KEY &&
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

function keyBytes(base64url: string): Uint8Array {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(base64url.length / 4) * 4, '=')
  return Uint8Array.from(atob(base64), c => c.charCodeAt(0))
}

export async function pushSubscribed(): Promise<boolean> {
  if (!pushConfigured()) return false
  const registration = await navigator.serviceWorker.getRegistration('/sw.js')
  return !!(await registration?.pushManager.getSubscription())
}

// Asks for permission, subscribes this browser and stores the subscription.
// Returns false when permission is refused.
export async function subscribePush(supabase: SupabaseClient): Promise<boolean> {
  if (!pushConfigured()) return false
  if ((await Notification.requestPermission()) !== 'granted') return false

  const registration = await navigator.serviceWorker.register('/sw.js')
  await navigator.serviceWorker.ready
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(VAPID_PUBLIC_KEY!) as BufferSource,
    }))

  const json = subscription.toJSON()
  const {
    data: { session },
  } = await supabase.auth.getSession()
  if (!session || !json.endpoint || !json.keys?.p256dh || !json.keys.auth) return false

  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: session.user.id,
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
      user_agent: navigator.userAgent.slice(0, 200),
    },
    { onConflict: 'endpoint' }
  )
  if (error) throw error
  return true
}
