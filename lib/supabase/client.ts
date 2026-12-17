import { createBrowserClient } from '@supabase/ssr'
import { notify } from '@/lib/notices'

// The Todo store reports its own failures, with the task's name.
const SELF_REPORTING = /^\/rest\/v1\/(?:rpc\/(?:complete_task|uncomplete_task|set_task_tags)|todos|todo_lists|tags|task_tags|recurrences)$/

// supabase-js returns errors instead of throwing, so a write whose result is
// never checked fails silently and the app looks saved. Watching the transport
// means every module, including the next one, says so without extra code.
export function isWatchedWrite(url: string, method: string): boolean {
  if (method === 'GET' || method === 'HEAD') return false
  const path = new URL(url, 'http://local').pathname
  if (!path.startsWith('/rest/v1/') || SELF_REPORTING.test(path)) return false
  // Other RPCs are reads sent as POST.
  return !path.startsWith('/rest/v1/rpc/')
}

const watchedFetch: typeof fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input)
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  const watched = isWatchedWrite(url, method)
  try {
    const res = await fetch(input, init)
    if (watched && !res.ok) notify({ kind: 'error', message: `That didn't save (error ${res.status}). Try again.` }, 8000)
    return res
  } catch (e) {
    if (watched) notify({ kind: 'error', message: "That didn't save. Check your connection and try again." }, 8000)
    throw e
  }
}

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { fetch: watchedFetch } }
  )
}
