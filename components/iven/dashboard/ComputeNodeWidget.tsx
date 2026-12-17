'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { useNodeStatus } from '@/components/compute-node/useNodeStatus'
import { createClient } from '@/lib/supabase/client'
import { DEFAULT_HOST, formatAgo, isOnline, pct } from '@/lib/compute-node/metrics'

export default function ComputeNodeWidget() {
  const supabase = useMemo(() => createClient(), [])
  const { rows, loading, now } = useNodeStatus(supabase)
  const row = rows.find(r => r.host_name === DEFAULT_HOST) ?? rows[0]
  const p = row?.payload
  const stats: [string, string][] = []
  if (p?.cpu?.load_pct != null) stats.push(['CPU', `${Math.round(p.cpu.load_pct)}%`])
  if (p?.ram) stats.push(['Memory', `${Math.round(pct(p.ram.used_gb, p.ram.total_gb))}%`])
  if (p?.cpu?.temp_c != null) stats.push(['CPU temp', `${Math.round(p.cpu.temp_c)}°C`])
  const disk = p?.disks?.[0]
  if (disk) stats.push([`${disk.letter}: free`, `${Math.round(disk.total_gb - disk.used_gb)} GB`])
  const online = isOnline(row?.received_at, now)

  return (
    <Link
      href={row ? '/apps/compute-node?tab=metrics' : '/apps/compute-node?tab=settings'}
      className="flex h-full flex-col rounded-[18px] p-6 font-ui"
      style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-border)', color: 'var(--iven-text)' }}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-semibold">{row?.host_name ?? 'Compute node'}</h2>
        <span className="text-[14px]" style={{ color: 'var(--iven-soft)' }}>
          {loading ? 'Checking…' : !row ? 'Not set up' : online ? 'Online' : `Offline, seen ${formatAgo(row.received_at, now)}`}
        </span>
      </div>
      {stats.length > 0 ? (
        <dl className="m-0 mt-4 flex flex-wrap gap-x-8 gap-y-3" style={{ opacity: online ? 1 : 0.6 }}>
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt className="text-[13px]" style={{ color: 'var(--iven-soft)' }}>{label}</dt>
              <dd className="m-0 text-[22px] font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        !loading && <p className="mt-2 text-[15px]" style={{ color: 'var(--iven-soft)' }}>Run the one-line installer on the tower to see it here.</p>
      )}
    </Link>
  )
}
