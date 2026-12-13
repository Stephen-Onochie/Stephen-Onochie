import type { SupabaseClient } from '@supabase/supabase-js'
import type { HistoryRange, HistoryRow, NodeStatusRow } from '@/types/compute-node'
import { downsample, historySince, normalizePayload } from './metrics'

export async function fetchStatuses(supabase: SupabaseClient): Promise<NodeStatusRow[]> {
  const { data, error } = await supabase
    .from('compute_node_status')
    .select('host_name, received_at, payload')
    .order('host_name')
  if (error) throw new Error(error.message)
  return (data ?? []).map(r => ({ ...r, payload: normalizePayload(r.payload) }))
}

export async function fetchHistory(
  supabase: SupabaseClient,
  host: string,
  range: HistoryRange,
  now = Date.now()
): Promise<HistoryRow[]> {
  const since = historySince(range, now)
  const rows: HistoryRow[] = []
  const PAGE = 1000
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('compute_node_history')
      .select('bucket, cpu_temp_c, gpu_temp_c, cpu_load_pct, gpu_load_pct, ram_used_pct')
      .eq('host_name', host)
      .gte('bucket', since)
      .order('bucket', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) throw new Error(error.message)
    const page = (data ?? []).map(r => ({
      bucket: r.bucket,
      cpu_temp_c: r.cpu_temp_c == null ? null : Number(r.cpu_temp_c),
      gpu_temp_c: r.gpu_temp_c == null ? null : Number(r.gpu_temp_c),
      cpu_load_pct: r.cpu_load_pct == null ? null : Number(r.cpu_load_pct),
      gpu_load_pct: r.gpu_load_pct == null ? null : Number(r.gpu_load_pct),
      ram_used_pct: r.ram_used_pct == null ? null : Number(r.ram_used_pct),
    }))
    rows.push(...page)
    if (page.length < PAGE) break
  }
  return downsample(rows)
}

export function subscribeStatuses(
  supabase: SupabaseClient,
  userId: string,
  onRow: (row: NodeStatusRow) => void,
  onState: (subscribed: boolean) => void
) {
  const channel = supabase
    .channel(`compute_node_status:${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'compute_node_status', filter: `user_id=eq.${userId}` },
      payload => {
        const row = payload.new as { host_name?: string; received_at?: string; payload?: unknown }
        if (!row?.host_name || !row.received_at) return
        onRow({ host_name: row.host_name, received_at: row.received_at, payload: normalizePayload(row.payload) })
      }
    )
    .subscribe(status => onState(status === 'SUBSCRIBED'))
  return () => {
    supabase.removeChannel(channel)
  }
}
