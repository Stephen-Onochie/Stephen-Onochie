'use client'

import FromApps from '@/components/todo/FromApps'
import { useAgenda } from '@/hooks/useAgenda'

export default function FromAppsWidget() {
  const items = useAgenda()
  return (
    <div
      className="flex h-full flex-col overflow-y-auto rounded-[18px] p-6 font-ui"
      style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-border)' }}
    >
      <h2 className="mb-1 text-[17px] font-semibold" style={{ color: 'var(--iven-text)' }}>From your apps</h2>
      {items.length ? (
        <div className="-ml-3"><FromApps items={items} /></div>
      ) : (
        <p className="text-[15px]" style={{ color: 'var(--iven-soft)' }}>Nothing needs you today.</p>
      )}
    </div>
  )
}
