'use client'

import { Suspense, useCallback, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import IvenModule from '@/components/iven/IvenModule'
import { createClient } from '@/lib/supabase/client'
import StatusStrip from '@/components/compute-node/StatusStrip'
import MetricsPanel from '@/components/compute-node/MetricsPanel'
import VaultView from '@/components/compute-node/VaultView'
import SettingsPanel from '@/components/compute-node/SettingsPanel'
import { useNodeStatus } from '@/components/compute-node/useNodeStatus'
import { DEFAULT_HOST } from '@/lib/compute-node/metrics'

const TABS = [
  { key: 'graph', label: 'Mind map' },
  { key: 'metrics', label: 'Metrics' },
  { key: 'settings', label: 'Settings' },
] as const

type Tab = (typeof TABS)[number]['key']

function ComputeNode() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = useMemo(() => createClient(), [])
  const param = searchParams.get('tab')
  const tab: Tab = TABS.some(t => t.key === param) ? (param as Tab) : 'graph'
  const { rows, loading, now } = useNodeStatus(supabase)
  const [graphKey, setGraphKey] = useState(0)
  const row = rows.find(r => r.host_name === DEFAULT_HOST) ?? rows[0] ?? null

  const go = useCallback((t: Tab) => router.replace(`/apps/compute-node?tab=${t}`, { scroll: false }), [router])

  return (
    <IvenModule index={17} title="Compute Node">
      <StatusStrip row={row} now={now} loading={loading} onSetup={() => go('settings')} />

      <div className="flex gap-1 mb-5" style={{ borderBottom: '1px solid var(--iven-grid)' }} role="tablist">
        {TABS.map(t => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => go(t.key)}
            className="font-mono text-[11px] font-semibold tracking-[1.5px] uppercase px-4 py-2.5 transition-colors"
            style={{
              color: tab === t.key ? 'var(--iven-text)' : 'var(--iven-muted)',
              borderBottom: `2px solid ${tab === t.key ? 'var(--iven-accent)' : 'transparent'}`,
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'graph' && <VaultView key={graphKey} onOpenSettings={() => go('settings')} />}
      {tab === 'metrics' && <MetricsPanel supabase={supabase} row={row} now={now} onSetup={() => go('settings')} />}
      {tab === 'settings' && <SettingsPanel onSaved={() => setGraphKey(k => k + 1)} />}
    </IvenModule>
  )
}

export default function ComputeNodePage() {
  return (
    <Suspense fallback={<div className="p-8"><div className="iven-indeterminate-track" /></div>}>
      <ComputeNode />
    </Suspense>
  )
}
