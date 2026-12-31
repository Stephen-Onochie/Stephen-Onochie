'use client'

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Eye, EyeOff } from 'lucide-react'
import IvenModule from '@/components/iven/IvenModule'
import BanksTab from '@/components/finance/BanksTab'
import BillsTab from '@/components/finance/BillsTab'
import BudgetTab from '@/components/finance/BudgetTab'
import DoublesCard from '@/components/finance/DoublesCard'
import HomeTab from '@/components/finance/HomeTab'
import ImportTab from '@/components/finance/ImportTab'
import ReviewTab from '@/components/finance/ReviewTab'
import SpendingTab from '@/components/finance/SpendingTab'
import TransactionsTab from '@/components/finance/TransactionsTab'
import { HideAmounts, button, secondary } from '@/components/finance/ui'
import { todayEastern } from '@/lib/dates'
import { loadBook, type Book } from '@/lib/finance/book'
import { createClient } from '@/lib/supabase/client'

const TABS = [
  ['home', 'Home'], ['spending', 'Spending'], ['transactions', 'Transactions'], ['budget', 'Budget'], ['bills', 'Bills'], ['review', 'Review'], ['banks', 'Banks'], ['import', 'Import'],
] as const
type Tab = (typeof TABS)[number][0]

function Finance() {
  const router = useRouter()
  const params = useSearchParams()
  const param = params.get('tab')
  const today = todayEastern()
  const supabase = useMemo(() => createClient(), [])
  const [data, setData] = useState<Book | null>(null)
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
    try {
      setData(await loadBook(supabase, today))
      setState('ready')
    } catch (e) {
      console.error('finance load failed', e)
      setState('error')
    }
  }, [supabase, today])

  useEffect(() => {
    load()
  }, [load, version])

  const changed = () => setVersion(v => v + 1)
  const go = (t: string, category?: string) => {
    router.push(`/apps/finance?tab=${t}${category ? `&category=${category}` : ''}`)
  }
  const tab: Tab = TABS.some(([k]) => k === param) ? (param as Tab) : data && !data.txs.length ? 'import' : 'home'
  const waiting = data ? data.review + data.unsorted + data.doubles.length : 0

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
            {tab === 'home' && <HomeTab book={data} today={today} supabase={supabase} onChanged={changed} go={go} />}
            {tab === 'spending' && <SpendingTab book={data} today={today} go={go} />}
            {tab === 'budget' && <BudgetTab book={data} today={today} supabase={supabase} onChanged={changed} />}
            {tab === 'bills' && <BillsTab book={data} today={today} supabase={supabase} onChanged={changed} />}
            {tab === 'transactions' && <TransactionsTab key={params.get('category') ?? ''} initialCategory={params.get('category') ?? ''} supabase={supabase} categories={data.categories} accounts={data.accounts} version={version} onChanged={changed} />}
            {tab === 'review' && data.doubles.length > 0 && <div className="mb-4 max-w-[860px]"><DoublesCard supabase={supabase} doubles={data.doubles} accounts={data.accounts} onChanged={changed} /></div>}
            {tab === 'review' && <ReviewTab supabase={supabase} categories={data.categories} accounts={data.accounts} unsorted={data.unsorted} version={version} onChanged={changed} />}
            {tab === 'banks' && <BanksTab connections={data.connections} onChanged={changed} />}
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
