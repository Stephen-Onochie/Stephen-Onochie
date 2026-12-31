import type { SupabaseClient } from '@supabase/supabase-js'
import type { FinanceAccount, FinanceBill, FinanceCategory, FinanceConnection, FinanceSettings } from '@/types/finance'
import { findDoubles, isWallet, type BankTx, type Double } from './doubles'
import { cadenceFor, findRecurring, type Cadence, type Kinds, type Recurring } from './insights'

export interface Bill {
  key: string
  name: string
  amount: number
  cadence: Cadence | null
  yearly: number
  next: string
  source: 'detected' | 'manual' | 'trial'
  status: FinanceBill['status']
  reviewedOn: string | null
  wasAmount: number | null
  since: string | null
}

export interface Book {
  /** Personal transactions; money in business accounts is left out. */
  txs: BankTx[]
  accounts: FinanceAccount[]
  categories: FinanceCategory[]
  kinds: Kinds
  bills: Bill[]
  paychecks: Recurring[]
  doubles: Double[]
  settings: FinanceSettings
  connections: FinanceConnection[]
  review: number
  unsorted: number
}

const PAGE = 1000

async function allTransactions(db: SupabaseClient) {
  const rows: (BankTx & { needs_review: boolean })[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from('finance_transactions')
      .select('id, date, amount, name, raw_name, account_id, category_id, ignored, pending, needs_review')
      .order('date', { ascending: false }).order('id').range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...(data as typeof rows))
    if (data.length < PAGE) return rows
  }
}

export function mergeBills(found: Recurring[], saved: FinanceBill[]): Bill[] {
  const byKey = new Map(saved.map(b => [b.key, b]))
  const detected = found.map((r): Bill => {
    const s = byKey.get(r.key)
    return {
      key: r.key, name: s?.name ?? r.name, amount: r.amount, cadence: r.cadence, yearly: r.yearly, next: r.next, source: 'detected',
      status: s?.status ?? 'active', reviewedOn: s?.reviewed_on ?? null, wasAmount: r.wasAmount, since: r.since,
    }
  })
  const typed = saved.filter(b => b.kind !== 'detected' && b.next_date && b.amount !== null).map((b): Bill => {
    const cadence = b.cadence_days ? cadenceFor(b.cadence_days) : null
    return {
      key: b.key, name: b.name, amount: b.amount!, cadence, next: b.next_date!, source: b.kind as 'manual' | 'trial', status: b.status,
      yearly: cadence ? Math.round(b.amount! * (cadence.months ? 12 / cadence.months : cadence.days === 7 ? 52 : 26) * 100) / 100 : b.amount!,
      reviewedOn: b.reviewed_on, wasAmount: null, since: null,
    }
  })
  return [...detected, ...typed].sort((a, b) => a.next.localeCompare(b.next))
}

export async function loadBook(db: SupabaseClient, today: string): Promise<Book> {
  const [rows, accts, cats, bills, settings, banks] = await Promise.all([
    allTransactions(db),
    db.from('finance_accounts').select('id, name, institution, mask, kind, balance, balance_at, included, business, usable_from, connection_id, credit_limit, statement_balance, min_payment, payment_due').order('name'),
    db.from('finance_categories').select('id, name, kind, color, monthly_cap').order('name'),
    db.from('finance_bills').select('id, key, name, kind, status, amount, cadence_days, next_date, reviewed_on'),
    db.from('finance_settings').select('invest_pct, cushion').maybeSingle(),
    db.from('finance_connections').select('id, institution, kind, status, error, last_synced').order('created_at'),
  ])
  for (const q of [accts, cats, bills, settings, banks]) if (q.error) throw q.error
  const accounts = accts.data as FinanceAccount[]
  const categories = cats.data as FinanceCategory[]
  const kinds: Kinds = new Map(categories.map(c => [c.id, c.kind]))
  const business = new Set(accounts.filter(a => a.business).map(a => a.id))
  const txs = rows.filter(t => !t.account_id || !business.has(t.account_id))
  const doubles = findDoubles(txs, kinds, new Set(accounts.filter(isWallet).map(a => a.id)))
  // Bills are found with the extra copies set aside, so nothing is listed twice.
  const extra = new Set(doubles.flatMap(d => d.extras.map(t => t.id)))
  const clean = txs.filter(t => !extra.has(t.id))
  return {
    txs, accounts, categories, kinds, doubles,
    // Foreign and ATM fees follow trips, not a schedule.
    bills: mergeBills(findRecurring(clean, kinds, 'spend', today).filter(r => !/international|foreign|conversion|\batm\b/i.test(r.name)), bills.data as FinanceBill[]),
    paychecks: findRecurring(clean, kinds, 'income', today),
    settings: (settings.data as FinanceSettings | null) ?? { invest_pct: 30, cushion: 0 },
    connections: banks.data as FinanceConnection[],
    review: rows.filter(t => t.needs_review).length,
    unsorted: rows.filter(t => !t.category_id && !t.needs_review && !t.ignored).length,
  }
}

/** Every date a bill lands on inside [from, to]. */
export function billDates(next: string, cadence: Cadence | null, from: string, to: string, step: (d: string, c: Cadence) => string): string[] {
  const out: string[] = []
  for (let d = next, i = 0; d <= to && i < 60; i++) {
    if (d >= from) out.push(d)
    if (!cadence) break
    d = step(d, cadence)
  }
  return out
}
