import { addDaysToDateStr } from '@/lib/dates'
import type { CategoryKind } from '@/types/finance'
import { merchantKey } from './rules'

export interface Tx {
  id: string
  date: string
  amount: number
  name: string
  account_id: string | null
  category_id: string | null
  ignored: boolean
  pending: boolean
}
export type Kinds = Map<string, CategoryKind>

const cents = (n: number) => Math.round(n * 100) / 100
const sum = (list: number[]) => cents(list.reduce((a, b) => a + b, 0))
const median = (list: number[]) => {
  const s = [...list].sort((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000)

/**
 * What a transaction counts as. Refunds stay with spending and shrink it.
 * Unsorted money counts by its direction, which is how Rocket Money does it.
 */
export function countsAs(t: Tx, kinds: Kinds): CategoryKind | null {
  if (t.ignored) return null
  return (t.category_id && kinds.get(t.category_id)) || (t.amount < 0 ? 'spend' : 'income')
}

export const monthOf = (date: string) => date.slice(0, 7)
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number)
  const n = y * 12 + (m - 1) + by
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`
}
export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

export interface MonthTotals {
  spend: number
  income: number
  /** Net spending by category id; '' holds unsorted. */
  byCategory: Map<string, number>
  byDay: number[]
}

/** Totals for a month, optionally only through a day of it (for fair comparisons). */
export function monthTotals(txs: Tx[], kinds: Kinds, month: string, throughDay = 31): MonthTotals {
  const byCategory = new Map<string, number>()
  const byDay = Array(daysInMonth(month)).fill(0) as number[]
  let spend = 0
  let income = 0
  for (const t of txs) {
    if (monthOf(t.date) !== month || Number(t.date.slice(8)) > throughDay) continue
    const kind = countsAs(t, kinds)
    if (kind === 'income') income += t.amount
    if (kind !== 'spend') continue
    spend -= t.amount
    byDay[Number(t.date.slice(8)) - 1] -= t.amount
    byCategory.set(t.category_id ?? '', cents((byCategory.get(t.category_id ?? '') ?? 0) - t.amount))
  }
  return { spend: cents(spend), income: cents(income), byCategory, byDay: byDay.map(cents) }
}

export const runningTotal = (days: number[]) => {
  let n = 0
  return days.map(d => (n = cents(n + d)))
}

/** Average of the last three full months, through the same day, skipping months before the history starts. */
export function threeMonthAverage(txs: Tx[], kinds: Kinds, month: string, throughDay = 31): MonthTotals | null {
  const first = txs.reduce((a, t) => (t.date < a ? t.date : a), '9999')
  const months = [1, 2, 3].map(n => shiftMonth(month, -n)).filter(m => `${m}-01` >= first)
  if (!months.length) return null
  const all = months.map(m => monthTotals(txs, kinds, m, throughDay))
  const byCategory = new Map<string, number>()
  for (const t of all) for (const [k, v] of t.byCategory) byCategory.set(k, (byCategory.get(k) ?? 0) + v)
  for (const [k, v] of byCategory) byCategory.set(k, cents(v / all.length))
  return {
    spend: cents(sum(all.map(t => t.spend)) / all.length),
    income: cents(sum(all.map(t => t.income)) / all.length),
    byCategory,
    byDay: Array.from({ length: 31 }, (_, i) => cents(sum(all.map(t => t.byDay[i] ?? 0)) / all.length)),
  }
}

export interface Cadence {
  label: string
  days: number
  months?: number
}
const CADENCES: (Cadence & { min: number; max: number; need: number })[] = [
  { label: 'Weekly', days: 7, min: 6, max: 8, need: 5 },
  { label: 'Every 2 weeks', days: 14, min: 12, max: 17, need: 4 },
  { label: 'Monthly', days: 30, months: 1, min: 26, max: 35, need: 3 },
  { label: 'Quarterly', days: 91, months: 3, min: 84, max: 98, need: 2 },
  { label: 'Yearly', days: 365, months: 12, min: 350, max: 380, need: 2 },
]

export function addCadence(date: string, c: Cadence): string {
  if (!c.months) return addDaysToDateStr(date, c.days)
  const month = shiftMonth(monthOf(date), c.months)
  return `${month}-${String(Math.min(Number(date.slice(8)), daysInMonth(month))).padStart(2, '0')}`
}
export const cadenceFor = (days: number): Cadence => CADENCES.find(c => c.days === days) ?? { label: `Every ${days} days`, days }

export interface Recurring {
  key: string
  name: string
  cadence: Cadence
  /** Positive dollars, the latest charge or paycheck. */
  amount: number
  yearly: number
  last: string
  next: string
  since: string
  count: number
  /** The steady price before the latest change, when it went up. */
  wasAmount: number | null
}

/** Turns bank wording into a short name for a bill. */
export function billName(raw: string): string {
  const s = raw
    .replace(/^(recurring|debit card)?\s*purchase at\s+/i, '')
    .replace(/^(payment to|withdrawal ach|deposit ach|early pay:?)\s+/i, '')
    .replace(/,.*$/, '')
    .replace(/\s+(id|co|st|ppd|web)[:-].*$/i, '')
    .replace(/\s+\S*(x{3,}|\d{4,})\S*.*$/i, '')
    .replace(/\s+(?=\S*\d)(?=\S*[a-z])[a-z0-9]{8,}\b/gi, '')
    .replace(/\b(\w+)(\s+\1\b)+/gi, '$1')
    .replace(/\b(inc|llc)\.?$/i, '')
    .trim()
  if (!s) return raw
  return s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s/(])([a-z])/g, (_, p, c) => p + c.toUpperCase()) : s
}

/**
 * Finds charges (or paychecks) that repeat on a schedule. Charges must also
 * repeat at a steady price, so a favourite lunch spot isn't called a bill.
 */
export function findRecurring(txs: Tx[], kinds: Kinds, kind: 'spend' | 'income', today: string): Recurring[] {
  const groups = new Map<string, Tx[]>()
  for (const t of txs) {
    if (kind === 'income' && (t.amount < 20 || /interest|dividend/i.test(t.name))) continue
    if (countsAs(t, kinds) !== kind || (kind === 'spend' ? t.amount >= 0 : t.amount <= 0)) continue
    const key = merchantKey(t.name)
    groups.set(key, [...(groups.get(key) ?? []), t])
  }
  const detect = (key: string, list: Tx[]): Recurring | null => {
    // One entry per day; keep the schedule of the last stretch only.
    const byDate = new Map<string, { date: string; amount: number; name: string }>()
    for (const t of [...list].sort((a, b) => a.date.localeCompare(b.date))) {
      const d = byDate.get(t.date)
      if (d) d.amount = cents(d.amount + Math.abs(t.amount))
      else byDate.set(t.date, { date: t.date, amount: Math.abs(t.amount), name: t.name })
    }
    const all = [...byDate.values()]
    const cadence = CADENCES.find(c => {
      const recent = all.slice(-Math.max(c.need, 6))
      if (recent.length < c.need) return false
      const gaps = recent.slice(1).map((x, i) => daysBetween(recent[i].date, x.date))
      const fits = gaps.filter(g => g >= c.min && g <= c.max).length
      return median(gaps) >= c.min && median(gaps) <= c.max && fits / gaps.length >= 0.6
    })
    if (!cadence) return null
    const run = all.slice(-6)
    const last = run[run.length - 1]
    if (daysBetween(last.date, today) > cadence.max * 1.5) return null
    let wasAmount: number | null = null
    if (kind === 'spend') {
      const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.5, b * 0.03)
      const before = run.slice(0, -1)
      const usual = median(before.map(x => x.amount))
      const steady = before.filter(x => near(x.amount, usual)).length / before.length >= 0.75
      if (last.amount > usual * 1.8 || last.amount < usual * 0.5) return null
      const similar = run.filter(x => Math.abs(x.amount - median(run.map(r => r.amount))) <= median(run.map(r => r.amount)) * 0.15).length
      if (!steady && similar / run.length < 0.75) return null
      if (steady && before.length >= 2 && last.amount > usual * 1.02 + 0.01 && last.amount < usual * 1.8) wasAmount = usual
    }
    let next = last.date
    do next = addCadence(next, cadence)
    while (next < addDaysToDateStr(today, -4))
    return {
      key, name: billName(last.name), cadence, amount: last.amount, last: last.date, next, wasAmount, since: all[0].date, count: all.length,
      yearly: cents(last.amount * (cadence.months ? 12 / cadence.months : cadence.days === 7 ? 52 : 26)),
    }
  }
  const found: Recurring[] = []
  for (const [key, list] of groups) {
    const whole = detect(key, list)
    if (whole) {
      found.push(whole)
      continue
    }
    // App stores bill many subscriptions under one name, so try each price.
    if (kind !== 'spend') continue
    const byPrice = new Map<number, Tx[]>()
    for (const t of list) byPrice.set(t.amount, [...(byPrice.get(t.amount) ?? []), t])
    for (const [price, some] of byPrice) {
      const one = some.length >= 3 ? detect(`${key}|${Math.abs(price)}`, some) : null
      if (one) found.push(one)
    }
  }
  return found.sort((a, b) => a.next.localeCompare(b.next))
}

export interface SafeToSpend {
  value: number
  payday: string | null
  days: number
  parts: { label: string; amount: number }[]
}

/** Checking − cards − bills before payday − what's still owed to investing − the cushion. */
export function safeToSpend(input: {
  cash: number
  owedOnCards: number
  bills: { amount: number; next: string }[]
  paychecks: Recurring[]
  txs: Tx[]
  kinds: Kinds
  investCategoryIds: Set<string>
  investPct: number
  cushion: number
  today: string
}): SafeToSpend {
  const { today } = input
  const upcoming = input.paychecks.map(p => p.next).filter(d => d > today).sort()
  const payday = upcoming[0] ?? null
  const until = payday ?? `${monthOf(today)}-${daysInMonth(monthOf(today))}`
  const due = sum(input.bills.filter(b => b.next >= today && b.next < until).map(b => b.amount))
  // Investing share of this month's paychecks that hasn't been moved to investments yet.
  const month = monthOf(today)
  const keys = new Set(input.paychecks.map(p => p.key))
  const paid = sum(input.txs.filter(t => monthOf(t.date) === month && t.amount > 0 && countsAs(t, input.kinds) === 'income' && keys.has(merchantKey(t.name))).map(t => t.amount))
  const invested = sum(input.txs.filter(t => monthOf(t.date) === month && t.amount < 0 && t.category_id && input.investCategoryIds.has(t.category_id)).map(t => -t.amount))
  const toInvest = Math.max(0, cents((paid * input.investPct) / 100 - invested))
  const parts = [
    { label: 'In checking', amount: cents(input.cash) },
    { label: 'Owed on cards', amount: -cents(input.owedOnCards) },
    { label: payday ? 'Bills before payday' : 'Bills this month', amount: -due },
    { label: 'Still to invest', amount: -toInvest },
    { label: 'Cushion', amount: -input.cushion },
  ].filter((p, i) => i < 2 || p.amount)
  return { value: sum(parts.map(p => p.amount)), payday, days: Math.max(1, daysBetween(today, until)), parts }
}
