'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { NodeStatusRow } from '@/types/compute-node'
import { fetchStatuses, subscribeStatuses } from '@/lib/compute-node/supabase'

const POLL_MS = 30_000
const TICK_MS = 5_000

export function useNodeStatus(supabase: SupabaseClient) {
  const [rows, setRows] = useState<NodeStatusRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const liveRef = useRef(false)

  const load = useCallback(async () => {
    try {
      setRows(await fetchStatuses(supabase))
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [supabase])

  useEffect(() => {
    load()
    let unsub: (() => void) | undefined
    let cancelled = false
    supabase.auth.getUser().then(({ data }) => {
      if (cancelled || !data.user) return
      unsub = subscribeStatuses(
        supabase,
        data.user.id,
        row => setRows(prev => [...prev.filter(r => r.host_name !== row.host_name), row].sort((a, b) => a.host_name.localeCompare(b.host_name))),
        live => {
          liveRef.current = live
        }
      )
    })
    return () => {
      cancelled = true
      unsub?.()
    }
  }, [supabase, load])

  // Realtime can drop silently on sleep/wake; poll while it isn't joined and
  // refetch whenever the tab comes back.
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), TICK_MS)
    const poll = setInterval(() => {
      if (!liveRef.current) load()
    }, POLL_MS)
    const onFocus = () => load()
    window.addEventListener('focus', onFocus)
    return () => {
      clearInterval(tick)
      clearInterval(poll)
      window.removeEventListener('focus', onFocus)
    }
  }, [load])

  return { rows, loading, error, now, reload: load }
}
