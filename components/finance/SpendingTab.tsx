'use client'

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { Book } from '@/lib/finance/book'
import { feeTip } from '@/lib/finance/coach'
import { countsAs, monthOf, monthTotals, shiftMonth, threeMonthAverage } from '@/lib/finance/insights'
import { merchantKey } from '@/lib/finance/rules'
import { Donut, HeatMonth } from './charts'
import { Money, card, soft } from './ui'

const SLOTS = 6
const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const arrow = 'inline-flex h-11 w-11 items-center justify-center rounded-lg disabled:opacity-30'

function Change({ now, before }: { now: number; before: number }) {
  const d = Math.round((now - before) * 100) / 100
  if (Math.abs(d) < 1) return <span style={soft}>Same</span>
  return <span style={{ color: d > 0 ? 'var(--iven-late)' : 'var(--iven-soft)' }}><Money value={-Math.abs(d)} /> {d > 0 ? 'more' : 'less'}</span>
}

export default function SpendingTab({ book, today, go }: { book: Book; today: string; go: (tab: string, category?: string) => void }) {
  const current = monthOf(today)
  const [month, setMonth] = useState(current)
  const [against, setAgainst] = useState<'last' | 'avg'>('last')
  const [day, setDay] = useState<number | null>(null)
  const through = month === current ? Number(today.slice(8)) : 31
  const first = book.txs.length ? monthOf(book.txs[book.txs.length - 1].date) : current

  const v = useMemo(() => {
    const now = monthTotals(book.txs, book.kinds, month)
    const last = monthTotals(book.txs, book.kinds, shiftMonth(month, -1), through)
    const avg = threeMonthAverage(book.txs, book.kinds, month, through)
    // Colors belong to the categories he spends most on overall, so they don't
    // change from month to month.
    const lifetime = new Map<string, number>()
    for (const t of book.txs) if (countsAs(t, book.kinds) === 'spend' && t.category_id) lifetime.set(t.category_id, (lifetime.get(t.category_id) ?? 0) - t.amount)
    const colors = new Map([...lifetime].sort((a, b) => b[1] - a[1]).slice(0, SLOTS).map(([id], i) => [id, `var(--fin-${i + 1})`]))
    const rows = [...now.byCategory].map(([id, value]) => ({ id, value, name: book.categories.find(c => c.id === id)?.name ?? 'Not sorted', color: colors.get(id) ?? 'var(--iven-muted)' })).sort((a, b) => b.value - a.value)
    const other = rows.filter(r => !colors.has(r.id) && r.value > 0).reduce((n, r) => n + r.value, 0)
    const slices = [...[...colors.keys()].flatMap(id => rows.filter(r => r.id === id && r.value > 0)), ...(other > 0 ? [{ id: 'other', name: 'Everything else', value: other, color: 'var(--iven-muted)' }] : [])]
    const spendRows = book.txs.filter(t => monthOf(t.date) === month && countsAs(t, book.kinds) === 'spend')
    const biggest = [...spendRows].sort((a, b) => a.amount - b.amount).slice(0, 5).filter(t => t.amount < 0)
    const stores = new Map<string, { name: string; n: number; total: number }>()
    for (const t of spendRows) {
      if (t.amount >= 0) continue
      const k = merchantKey(t.name)
      const s = stores.get(k) ?? { name: t.name, n: 0, total: 0 }
      stores.set(k, { name: s.name, n: s.n + 1, total: s.total - t.amount })
    }
    const frequent = [...stores.values()].filter(s => s.n > 1).sort((a, b) => b.n - a.n || b.total - a.total).slice(0, 5)
    const feeCat = book.categories.find(c => /^fees$/i.test(c.name))?.id
    const fees = new Map<string, { name: string; n: number; total: number }>()
    for (const t of book.txs) {
      if (t.date.slice(0, 4) !== month.slice(0, 4) || t.amount >= 0 || countsAs(t, book.kinds) !== 'spend' || !(t.category_id === feeCat || /service charge/i.test(t.name))) continue
      const k = merchantKey(t.name)
      const f = fees.get(k) ?? { name: t.name, n: 0, total: 0 }
      fees.set(k, { name: f.name, n: f.n + 1, total: f.total - t.amount })
    }
    return { now, last, avg, rows, slices, biggest, frequent, fees: [...fees.values()].sort((a, b) => b.total - a.total) }
  }, [book, month, through])

  const base = against === 'last' ? v.last : v.avg
  const onDay = day ? book.txs.filter(t => t.date === `${month}-${String(day).padStart(2, '0')}` && countsAs(t, book.kinds) === 'spend') : []

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Previous month" className={arrow} disabled={month <= first} onClick={() => { setMonth(shiftMonth(month, -1)); setDay(null) }}><ChevronLeft size={20} /></button>
          <h2 className="m-0 min-w-[150px] text-center text-[18px] font-bold">{monthName(month)}</h2>
          <button type="button" aria-label="Next month" className={arrow} disabled={month >= current} onClick={() => { setMonth(shiftMonth(month, 1)); setDay(null) }}><ChevronRight size={20} /></button>
        </div>
        <div role="group" aria-label="Compare with" className="flex gap-1">
          {([['last', 'vs last month'], ['avg', 'vs 3-month average']] as const).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={against === k} onClick={() => setAgainst(k)} className="min-h-[44px] rounded-lg px-3 text-[14px] font-semibold"
              style={against === k ? { background: 'var(--iven-text)', color: 'var(--iven-bg)' } : { border: '1px solid var(--iven-muted)' }}>{l}</button>
          ))}
        </div>
      </div>

      <section className="grid grid-cols-1 items-center gap-6 p-5 md:grid-cols-[240px_1fr]" style={card}>
        <Donut slices={v.slices} total={v.now.spend} />
        <div>
          <p className="mb-3 mt-0 text-[15px]"><Money value={v.now.income} className="font-semibold" /> in, <Money value={-v.now.spend} className="font-semibold" /> out. {base && <Change now={v.now.spend} before={base.spend} />}{base && (against === 'last' ? ' than last month' : ' than your average')}{base && month === current && ' by this day'}.</p>
          <ul className="m-0 list-none p-0">
            {v.rows.map(r => (
              <li key={r.id} style={{ borderTop: '1px solid var(--iven-hair)' }}>
                <button type="button" onClick={() => go('transactions', r.id || 'none')} className="flex min-h-[44px] w-full items-center gap-3 text-left text-[15px]">
                  <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-sm" style={{ background: r.color }} />
                  <span className="min-w-0 flex-1 truncate">{r.name}</span>
                  {base && <span className="hidden text-[13px] sm:inline"><Change now={r.value} before={base.byCategory.get(r.id) ?? 0} /></span>}
                  <Money value={-r.value} className="w-[96px] text-right font-semibold" />
                </button>
              </li>
            ))}
          </ul>
          {!v.rows.length && <p className="text-[15px]" style={soft}>No spending this month.</p>}
        </div>
      </section>

      <section className="p-5" style={card}>
        <h2 className="m-0 mb-3 text-[18px] font-bold">Day by day</h2>
        <HeatMonth month={month} days={v.now.byDay} selected={day} onSelect={setDay} />
        {day && <ul className="mb-0 mt-4 list-none p-0">{onDay.length ? onDay.map(t => <li key={t.id} className="flex justify-between gap-3 py-2 text-[15px]" style={{ borderTop: '1px solid var(--iven-hair)' }}><span className="min-w-0 truncate">{t.name}</span><Money value={t.amount} /></li>) : <li className="text-[15px]" style={soft}>Nothing spent that day.</li>}</ul>}
      </section>

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <section className="p-5" style={card}><h2 className="m-0 mb-2 text-[18px] font-bold">Biggest purchases</h2>
          <ul className="m-0 list-none p-0">{v.biggest.map(t => <li key={t.id} className="flex justify-between gap-3 py-2 text-[15px]" style={{ borderTop: '1px solid var(--iven-hair)' }}><span className="min-w-0 truncate">{t.name}</span><Money value={t.amount} className="font-semibold" /></li>)}</ul></section>
        <section className="p-5" style={card}><h2 className="m-0 mb-2 text-[18px] font-bold">Where you go most</h2>
          <ul className="m-0 list-none p-0">{v.frequent.map(s => <li key={s.name} className="flex justify-between gap-3 py-2 text-[15px]" style={{ borderTop: '1px solid var(--iven-hair)' }}><span className="min-w-0 truncate">{s.name}</span><span className="shrink-0">{s.n}× <Money value={-s.total} className="font-semibold" /></span></li>)}</ul></section>
      </div>

      {v.fees.length > 0 && (
        <section className="p-5" style={card}>
          <h2 className="m-0 text-[18px] font-bold">Fees in {month.slice(0, 4)}: <Money value={-v.fees.reduce((n, f) => n + f.total, 0)} /></h2>
          <ul className="mb-0 mt-3 list-none p-0">{v.fees.slice(0, 6).map(f => (
            <li key={f.name} className="py-2.5 text-[15px]" style={{ borderTop: '1px solid var(--iven-hair)' }}>
              <span className="flex justify-between gap-3"><span className="min-w-0 truncate font-semibold">{f.name}</span><span className="shrink-0">{f.n}× <Money value={-f.total} /></span></span>
              {feeTip(f.name) && <span className="mt-1 block text-[14px]" style={soft}>{feeTip(f.name)}</span>}
            </li>
          ))}</ul>
        </section>
      )}
    </div>
  )
}
