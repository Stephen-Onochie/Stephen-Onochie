'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { FinanceAccount, FinanceCategory, FinanceTransaction } from '@/types/finance'
import { TX_COLUMNS } from '@/lib/finance/columns'
import TransactionRow, { CategorySelect } from './TransactionRow'
import { button, card, field, fieldClass, secondary, soft } from './ui'

const PAGE = 60
const DAY = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

export default function TransactionsTab({ supabase, categories, accounts, version, initialCategory = '', onChanged }: {
  supabase: SupabaseClient
  categories: FinanceCategory[]
  accounts: FinanceAccount[]
  version: number
  initialCategory?: string
  onChanged: () => void
}) {
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState(initialCategory)
  const [account, setAccount] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [rows, setRows] = useState<FinanceTransaction[] | null>(null)
  const [total, setTotal] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(typed.trim())
      setLimit(PAGE)
    }, 250)
    return () => clearTimeout(t)
  }, [typed])

  useEffect(() => {
    let live = true
    let q = supabase.from('finance_transactions').select(TX_COLUMNS, { count: 'exact' })
    if (category === 'none') q = q.is('category_id', null)
    else if (category) q = q.eq('category_id', category)
    if (account) q = q.eq('account_id', account)
    const words = search.replace(/[%_\\"(),]/g, ' ').trim()
    if (words) q = q.or(['name', 'raw_name', 'note'].map(c => `${c}.ilike."%${words}%"`).join(','))
    q.order('date', { ascending: false }).order('id').range(0, limit - 1).then(({ data, count, error }) => {
      if (!live) return
      setError(error?.message ?? null)
      if (data) setRows(data as FinanceTransaction[])
      setTotal(count ?? 0)
    })
    return () => {
      live = false
    }
  }, [supabase, search, category, account, limit, version])

  const days = new Map<string, FinanceTransaction[]>()
  for (const r of rows ?? []) days.set(r.date, [...(days.get(r.date) ?? []), r])

  return (
    <div className="flex max-w-[860px] flex-col gap-4">
      <div className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr]">
        <input type="search" aria-label="Search transactions" placeholder="Search names and notes" value={typed} onChange={e => setTyped(e.target.value)} className={fieldClass} style={field} />
        <div><label className="sr-only" htmlFor="tx-category">Category</label><CategorySelect id="tx-category" categories={categories} value={category} empty="All categories" withNone onChange={v => { setCategory(v); setLimit(PAGE) }} /></div>
        <select aria-label="Account" value={account} onChange={e => { setAccount(e.target.value); setLimit(PAGE) }} className={fieldClass} style={field}>
          <option value="">All accounts</option>
          {accounts.map(a => <option key={a.id} value={a.id}>{a.name}{a.mask && ` ${a.mask}`}</option>)}
        </select>
      </div>
      {error && <p role="alert" className="m-0 text-[15px]" style={{ color: 'var(--iven-late)' }}>{error}</p>}
      {!rows ? !error && <div className="iven-indeterminate-track" /> : !rows.length ? (
        <p className="text-[15px]" style={soft}>{typed || category || account ? 'Nothing matches that.' : 'No transactions yet. Import your history to get started.'}</p>
      ) : (
        <>
          {[...days].map(([date, list]) => (
            <section key={date} className="px-4 pb-1 pt-3" style={card}>
              <h2 className="m-0 mb-1.5 text-[14px] font-semibold" style={soft}>{DAY.format(new Date(`${date}T12:00:00Z`))}</h2>
              <ul className="m-0 list-none p-0">
                {list.map(t => <TransactionRow key={`${t.id}:${t.name}:${t.category_id}:${t.ignored}`} tx={t} categories={categories} account={accounts.find(a => a.id === t.account_id)} onSaved={onChanged} />)}
              </ul>
            </section>
          ))}
          <div className="flex items-center gap-4 text-[14px]" style={soft}>
            <span className="tabular-nums">{rows.length.toLocaleString()} of {total.toLocaleString()}</span>
            {rows.length < total && <button type="button" className={button} style={secondary} onClick={() => setLimit(l => Math.min(l + PAGE, 1000))}>Show more</button>}
          </div>
        </>
      )}
    </div>
  )
}
