'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { loadAgenda } from '@/lib/agenda/load'
import type { AgendaItem } from '@/lib/agenda/build'

const REFRESH_MS = 5 * 60_000

// Refetched on focus, so coming back from the app you just used updates it.
export function useAgenda(): AgendaItem[] {
  const supabase = useMemo(() => createClient(), [])
  const [items, setItems] = useState<AgendaItem[]>([])

  useEffect(() => {
    let live = true
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      loadAgenda(supabase).then(next => live && setItems(next), e => console.error('agenda failed', e))
    }
    refresh()
    const id = setInterval(refresh, REFRESH_MS)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      live = false
      clearInterval(id)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [supabase])

  return items
}
