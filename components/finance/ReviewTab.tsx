'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Loader2 } from 'lucide-react'
import { TX_COLUMNS } from '@/lib/finance/columns'
import type { FinanceAccount, FinanceCategory, FinanceTransaction } from '@/types/finance'
import TransactionRow from './TransactionRow'
import { button, card, messageOf, post, primary, soft } from './ui'

export default function ReviewTab({ supabase, categories, accounts, unsorted, version, onChanged }: {
  supabase: SupabaseClient
  categories: FinanceCategory[]
  accounts: FinanceAccount[]
  unsorted: number
  version: number
  onChanged: () => void
}) {
  const [rows, setRows] = useState<FinanceTransaction[] | null>(null)
  const [left, setLeft] = useState<number | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    supabase.from('finance_transactions').select(TX_COLUMNS).eq('needs_review', true)
      .order('date', { ascending: false }).order('id').limit(50)
      .then(({ data, error }) => {
        if (!live) return
        if (error) setMessage(error.message)
        setRows((data as FinanceTransaction[]) ?? [])
      })
    return () => {
      live = false
    }
  }, [supabase, version])

  async function sort() {
    setMessage(null)
    setLeft(unsorted)
    let sorted = 0
    let review = 0
    try {
      for (;;) {
        const r = await post<{ sorted: number; review: number; remaining: number }>('/api/finance/sort')
        sorted += r.sorted
        review += r.review
        setLeft(r.remaining)
        if (r.remaining <= 0 || r.sorted + r.review === 0) break
      }
      setMessage(`Sorted ${sorted.toLocaleString()}. ${review ? `${review.toLocaleString()} need your call.` : 'Nothing needs your call.'}`)
    } catch (e) {
      setMessage(`${sorted + review ? `Sorted ${sorted + review} before stopping. ` : ''}${messageOf(e)}`)
    }
    setLeft(null)
    onChanged()
  }

  return (
    <div className="flex max-w-[860px] flex-col gap-4">
      {(unsorted > 0 || left !== null) && (
        <div className="p-5" style={card}>
          <h2 className="m-0 text-[18px] font-bold">{(left ?? unsorted).toLocaleString()} not sorted yet</h2>
          <p className="mb-4 mt-1.5 text-[15px] leading-relaxed" style={soft}>
            Claude sorts them by store and asks you about the ones it isn’t sure of. It sees names, amounts and dates, not your accounts or balances.
          </p>
          <button type="button" className={button} style={primary} disabled={left !== null} onClick={sort}>
            {left !== null ? <><Loader2 size={16} className="animate-spin" /> Sorting…</> : 'Sort them'}
          </button>
        </div>
      )}
      {message && <p role="status" className="m-0 text-[15px]">{message}</p>}
      {!rows ? <div className="iven-indeterminate-track" /> : rows.length > 0 ? (
        <section className="px-4 pb-1 pt-4" style={card}>
          <h2 className="m-0 mb-2 text-[18px] font-bold">Your call</h2>
          <ul className="m-0 list-none p-0">
            {rows.map((t, i) => <TransactionRow key={t.id} tx={t} categories={categories} account={accounts.find(a => a.id === t.account_id)} showDate startOpen={i === 0} onSaved={onChanged} />)}
          </ul>
        </section>
      ) : unsorted === 0 && <p className="m-0 text-[15px]" style={soft}>All caught up. Nothing needs your call.</p>}
    </div>
  )
}
