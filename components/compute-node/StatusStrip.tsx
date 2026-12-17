'use client'

import { Server } from 'lucide-react'
import type { NodeStatusRow } from '@/types/compute-node'
import { DEFAULT_HOST, formatAgo, formatUptime, isOnline } from '@/lib/compute-node/metrics'

export default function StatusStrip({
  row,
  now,
  loading,
  onSetup,
}: {
  row: NodeStatusRow | null
  now: number
  loading: boolean
  onSetup: () => void
}) {
  const online = isOnline(row?.received_at, now)
  const uptime = online ? formatUptime(row?.payload.uptime_s) : null

  return (
    <div
      className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl px-4 py-3 mb-5"
      style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-grid)' }}
    >
      <div className="flex items-center gap-2">
        <Server size={15} style={{ color: 'var(--iven-accent)' }} />
        <span className="tabular-nums text-[12px] font-semibold tracking-[0.06em]" style={{ color: 'var(--iven-text)' }}>
          {row?.host_name ?? DEFAULT_HOST}
        </span>
      </div>

      {loading ? (
        <span className="tabular-nums text-[11px]" style={{ color: 'var(--iven-muted)' }}>
          Checking…
        </span>
      ) : row ? (
        <>
          <span
            className="flex items-center gap-1.5 tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase px-2.5 py-1 rounded-full"
            style={{
              background: online ? 'rgba(94,122,78,0.16)' : 'color-mix(in srgb, var(--iven-muted) 16%, transparent)',
              color: online ? '#5E7A4E' : 'var(--iven-muted)',
            }}
            aria-live="polite"
          >
            <span
              className={online ? 'animate-pulse' : undefined}
              style={{ width: 7, height: 7, borderRadius: 99, background: online ? '#5E7A4E' : 'var(--iven-muted)' }}
            />
            {online ? 'Online' : 'Offline'}
          </span>
          {uptime && <Stat label="Uptime" value={uptime} />}
          <Stat label="Last seen" value={formatAgo(row.received_at, now)} />
          {row.payload.agent_version && <Stat label="Agent" value={`v${row.payload.agent_version}`} />}
        </>
      ) : (
        <button
          onClick={onSetup}
          className="tabular-nums text-[11px] underline underline-offset-4"
          style={{ color: 'var(--iven-muted)' }}
        >
          No reports yet. Set up the agent in Settings.
        </button>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span className="tabular-nums text-[11px]" style={{ color: 'var(--iven-muted)' }}>
      {label} <span style={{ color: 'var(--iven-text)' }}>{value}</span>
    </span>
  )
}
