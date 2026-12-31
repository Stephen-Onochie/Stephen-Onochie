'use client'

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Eye, EyeOff } from 'lucide-react'
import IvenModule from '@/components/iven/IvenModule'
import ImportTab from '@/components/finance/ImportTab'
import ReviewTab from '@/components/finance/ReviewTab'
import TransactionsTab from '@/components/finance/TransactionsTab'
import { HideAmounts, button, secondary } from '@/components/finance/ui'
import { createClient } from '@/lib/supabase/client'
import type { FinanceAccount, FinanceCategory } from '@/types/finance'

const TABS = [['transactions', 'Transactions'], ['review', 'Review'], ['import', 'Import']] as const
type Tab = (typeof TABS)[number][0]

interface Overview {
  total: number
  review: number
  unsorted: number
  categories: FinanceCategory[]
  accounts: FinanceAccount[]
}

function Finance() {
  const router = useRouter()
  const param = useSearchParams().get('tab')
  const supabase = useMemo(() => createClient(), [])
  const [data, setData] = useState<Overview | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'locked' | 'error'>('loading')
  const [version, setVersion] = useState(0)
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    try {
      setHidden(localStorage.getItem('finance-hide') === '1')
    } catch {}
  }, [])

  const load = useCallback(async () => {
    const { data: level } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (level && level.currentLevel !== 'aal2') return setState('locked')
    const count = () => supabase.from('finance_transactions').select('id', { count: 'exact', head: true })
    const [total, review, unsorted, cats, accts] = await Promise.all([
      count(),
      count().eq('needs_review', true),
      count().is('category_id', null).eq('needs_review', false).eq('ignored', false),
      supabase.from('finance_categories').select('id, name, kind, color').order('name'),
      supabase.from('finance_accounts').select('id, name, institution, mask, kind').order('name'),
    ])
    if ([total, review, unsorted, cats, accts].some(r => r.error)) return setState('error')
    setData({
      total: total.count ?? 0, review: review.count ?? 0, unsorted: unsorted.count ?? 0,
      categories: cats.data as FinanceCategory[], accounts: accts.data as FinanceAccount[],
    })
    setState('ready')
  }, [supabase])

  useEffect(() => {
    load()
  }, [load, version])

  const changed = () => setVersion(v => v + 1)
  const go = (t: Tab) => router.replace(`/apps/finance?tab=${t}`, { scroll: false })
  const tab: Tab = TABS.some(([k]) => k === param) ? (param as Tab) : data?.total === 0 ? 'import' : 'transactions'
  const waiting = data ? data.review + data.unsorted : 0

  return (
    <HideAmounts.Provider value={hidden}>
      <IvenModule title="Finance" right={
        <button type="button" className={button} style={secondary} aria-pressed={hidden} onClick={() => {
          setHidden(!hidden)
          try {
            localStorage.setItem('finance-hide', hidden ? '0' : '1')
          } catch {}
        }}>
          {hidden ? <Eye size={16} /> : <EyeOff size={16} />} {hidden ? 'Show amounts' : 'Hide amounts'}
        </button>
      }>
        {state === 'loading' && <div className="iven-indeterminate-track" />}
        {state === 'error' && <p role="alert" className="text-[15px]">Your finances didn’t load. Check your connection, then refresh.</p>}
        {state === 'locked' && (
          <p className="text-[15px]">
            Finance opens only after a two-factor code. <a className="underline" href="/login/verify?next=/apps/finance">Enter your code</a>, or{' '}
            <a className="underline" href="/apps/site-settings?tab=security">set up a device</a>.
          </p>
        )}
        {state === 'ready' && data && (
          <>
            <div role="tablist" className="iven-no-scrollbar mb-6 flex gap-1 overflow-x-auto" style={{ borderBottom: '1px solid var(--iven-grid)' }}>
              {TABS.map(([key, label]) => (
                <button key={key} role="tab" aria-selected={tab === key} onClick={() => go(key)} className="min-h-[44px] shrink-0 px-4 text-[15px] font-semibold"
                  style={{ color: tab === key ? 'var(--iven-text)' : 'var(--iven-soft)', borderBottom: `2px solid ${tab === key ? 'var(--iven-accent)' : 'transparent'}` }}>
                  {label}{key === 'review' && waiting > 0 && <span className="ml-1.5 tabular-nums">({waiting.toLocaleString()})</span>}
                </button>
              ))}
            </div>
            {tab === 'transactions' && <TransactionsTab supabase={supabase} categories={data.categories} accounts={data.accounts} version={version} onChanged={changed} />}
            {tab === 'review' && <ReviewTab supabase={supabase} categories={data.categories} accounts={data.accounts} unsorted={data.unsorted} version={version} onChanged={changed} />}
            {tab === 'import' && <ImportTab onDone={changed} />}
          </>
        )}
      </IvenModule>
    </HideAmounts.Provider>
  )
}

export default function FinancePage() {
  return (
    <Suspense fallback={<div className="p-8"><div className="iven-indeterminate-track" /></div>}>
      <Finance />
    </Suspense>
  )
}
