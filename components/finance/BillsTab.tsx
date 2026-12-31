'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { billDates, type Bill, type Book } from '@/lib/finance/book'
import { addCadence, billName, daysBetween, daysInMonth, monthOf, shiftMonth } from '@/lib/finance/insights'
import type { FinanceBill } from '@/types/finance'
import { Money, button, card, field, fieldClass, primary, secondary, soft } from './ui'

const nice = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const REVIEW_EVERY = 90

export default function BillsTab({ book, today, supabase, onChanged }: { book: Book; today: string; supabase: SupabaseClient; onChanged: () => void }) {
  const [month, setMonth] = useState(monthOf([today, ...book.bills.slice(0, 1).map(b => b.next)].sort().pop()!))
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const live = book.bills.filter(b => b.status !== 'dismissed')
  const gone = book.bills.filter(b => b.status === 'dismissed')
  const repeating = live.filter(b => b.cadence)
  const yearly = repeating.reduce((n, b) => n + b.yearly, 0)
  const raised = live.filter(b => b.wasAmount !== null)
  const stale = live.filter(b => !/\bfee\b|charge/i.test(b.name) && b.source !== 'trial' && b.status !== 'cancel' && (b.reviewedOn ? daysBetween(b.reviewedOn, today) > REVIEW_EVERY : !b.since || daysBetween(b.since, today) > REVIEW_EVERY))

  async function decide(b: Bill, status: FinanceBill['status']) {
    const row = { status, reviewed_on: today }
    const q = b.source === 'detected'
      ? supabase.from('finance_bills').upsert({ user_id: (await supabase.auth.getUser()).data.user!.id, key: b.key, name: b.name, kind: 'detected', ...row }, { onConflict: 'user_id,key' })
      : status === 'dismissed' ? supabase.from('finance_bills').delete().eq('key', b.key) : supabase.from('finance_bills').update(row).eq('key', b.key)
    const { error } = await q
    setMessage(error ? error.message : null)
    onChanged()
  }

  const from = `${month}-01`
  const to = `${month}-${daysInMonth(month)}`
  const marks = new Map<number, { name: string; amount: number }[]>()
  const mark = (date: string, m: { name: string; amount: number }) => marks.set(Number(date.slice(8)), [...(marks.get(Number(date.slice(8))) ?? []), m])
  for (const b of live) for (const d of billDates(b.next, b.cadence, from, to, addCadence)) mark(d, { name: b.name, amount: -b.amount })
  for (const p of book.paychecks) for (const d of billDates(p.next, p.cadence, from, to, addCadence)) mark(d, { name: `${billName(p.name)} paycheck`, amount: p.amount })
  const lead = new Date(`${from}T12:00:00Z`).getUTCDay()

  return (
    <div className="flex max-w-[960px] flex-col gap-4">
      <section className="p-5" style={card}>
        <h2 className="m-0 text-[24px] font-bold"><Money value={-yearly} /> a year</h2>
        <p className="mb-0 mt-1 text-[15px]" style={soft}>That’s <Money value={-yearly / 12} /> a month across {repeating.length} recurring charges.</p>
      </section>

      {raised.length > 0 && (
        <section className="p-5" style={{ ...card, borderColor: 'var(--iven-late)' }}>
          <h2 className="m-0 mb-1 text-[18px] font-bold">Prices that went up</h2>
          <ul className="m-0 list-none p-0">{raised.map(b => <li key={b.key} className="py-1.5 text-[15px]">{b.name}: <Money value={-b.wasAmount!} /> to <Money value={-b.amount} className="font-semibold" /></li>)}</ul>
        </section>
      )}
      {stale.length > 0 && (
        <section className="p-5" style={card}>
          <h2 className="m-0 mb-2 text-[18px] font-bold">Still using these?</h2>
          <ul className="m-0 list-none p-0">{stale.map(b => (
            <li key={b.key} className="flex flex-wrap items-center justify-between gap-2 py-2" style={{ borderTop: '1px solid var(--iven-hair)' }}>
              <span className="text-[15px]"><span className="font-semibold">{b.name}</span> <span style={soft}><Money value={-b.yearly} /> a year</span></span>
              <span className="flex gap-2"><button type="button" className={button} style={secondary} onClick={() => decide(b, 'keep')}>Yes, keep</button><button type="button" className={button} style={secondary} onClick={() => decide(b, 'cancel')}>I should cancel</button></span>
            </li>
          ))}</ul>
        </section>
      )}

      <section className="p-5" style={card}>
        <div className="mb-1 flex items-center justify-between gap-3"><h2 className="m-0 text-[18px] font-bold">Bills and subscriptions</h2><button type="button" className={button} style={secondary} onClick={() => setAdding(!adding)}>{adding ? 'Close' : 'Add one'}</button></div>
        {adding && (
          <form className="my-3 grid gap-3 sm:grid-cols-2" onSubmit={async e => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            const name = String(f.get('name')).trim()
            const amount = Number(String(f.get('amount')).replace(/[$,\s]/g, ''))
            const every = String(f.get('every'))
            const next = String(f.get('next'))
            if (!name || !Number.isFinite(amount) || amount < 0 || !next) return setMessage('It needs a name, a price and a date.')
            const { error } = await supabase.from('finance_bills').insert({ key: `typed|${name.toLowerCase()}|${next}`, name, amount, next_date: next, kind: every === 'trial' ? 'trial' : 'manual', cadence_days: every === 'trial' ? 30 : Number(every), reviewed_on: today })
            setMessage(error ? error.message : null)
            if (!error) {
              setAdding(false)
              onChanged()
            }
          }}>
            <label className="grid gap-1 text-[14px]">Name<input id="bill-name" name="name" maxLength={120} className={fieldClass} style={field} /></label>
            <label className="grid gap-1 text-[14px]">Price<input name="amount" inputMode="decimal" className={fieldClass} style={field} /></label>
            <label className="grid gap-1 text-[14px]">How often<select name="every" defaultValue="30" className={fieldClass} style={field}><option value="7">Weekly</option><option value="14">Every 2 weeks</option><option value="30">Monthly</option><option value="91">Quarterly</option><option value="365">Yearly</option><option value="trial">Free trial, then monthly</option></select></label>
            <label className="grid gap-1 text-[14px]">Next charge<input name="next" type="date" className={fieldClass} style={field} /></label>
            <button className={`${button} justify-self-start`} style={primary}>Add</button>
          </form>
        )}
        <ul className="m-0 list-none p-0">{live.map(b => {
          const days = daysBetween(today, b.next)
          return (
            <li key={b.key} style={{ borderTop: '1px solid var(--iven-hair)' }}>
              <button type="button" aria-expanded={open === b.key} onClick={() => setOpen(open === b.key ? null : b.key)} className="flex min-h-[60px] w-full items-center justify-between gap-3 py-2 text-left">
                <span className="min-w-0"><span className="block truncate text-[15px] font-semibold">{b.name}{b.status === 'cancel' && ' (cancel this)'}{b.source === 'trial' && ' (free trial)'}</span>
                  <span className="block text-[13px]" style={b.source === 'trial' && days <= 7 ? { color: 'var(--iven-late)' } : soft}>{b.cadence?.label ?? 'Once'}, {b.source === 'trial' ? 'starts charging' : 'next'} {days < 0 ? `expected ${nice(b.next)}` : days === 0 ? 'today' : days === 1 ? 'tomorrow' : nice(b.next)}</span></span>
                <span className="shrink-0 text-right"><Money value={-b.amount} className="block text-[15px] font-semibold" /><span className="block text-[13px]" style={soft}><Money value={-b.yearly} /> a year</span></span>
              </button>
              {open === b.key && <div className="flex flex-wrap gap-2 pb-4">
                <button type="button" className={button} style={secondary} onClick={() => decide(b, b.status === 'cancel' ? 'keep' : 'cancel')}>{b.status === 'cancel' ? 'I’m keeping it' : 'I should cancel'}</button>
                <button type="button" className={button} style={secondary} onClick={() => decide(b, 'dismissed')}>{b.source === 'detected' ? 'Not a bill' : 'Remove'}</button></div>}
            </li>
          )
        })}</ul>
        {!live.length && <p className="text-[15px]" style={soft}>No repeating charges found yet.</p>}
        {gone.length > 0 && <details className="mt-2 text-[14px]"><summary className="flex min-h-[44px] cursor-pointer items-center" style={soft}>{gone.length} marked as not a bill</summary>{gone.map(b => <p key={b.key} className="my-1">{b.name} <button type="button" className="min-h-[32px] underline" onClick={() => decide(b, 'active')}>Put back</button></p>)}</details>}
        {message && <p role="alert" className="text-[14px]" style={{ color: 'var(--iven-late)' }}>{message}</p>}
      </section>

      <section className="p-5" style={card}>
        <div className="mb-3 flex items-center gap-1">
          <button type="button" aria-label="Previous month" disabled={month <= monthOf(today)} className="inline-flex h-11 w-11 items-center justify-center disabled:opacity-30" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={20} /></button>
          <h2 className="m-0 text-[18px] font-bold">{new Date(`${month}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</h2>
          <button type="button" aria-label="Next month" className="inline-flex h-11 w-11 items-center justify-center" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={20} /></button>
        </div>
        <div className="hidden grid-cols-7 gap-1 sm:grid">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <span key={d} className="text-[13px]" style={soft}>{d}</span>)}
          {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
          {Array.from({ length: daysInMonth(month) }, (_, i) => (
            <div key={i} className="min-h-[76px] rounded-md p-1.5 text-[13px]" style={{ background: 'var(--iven-bg)', outline: `${month}-${String(i + 1).padStart(2, '0')}` === today ? '2px solid var(--iven-accent)' : undefined }}>
              <span className="tabular-nums" style={soft}>{i + 1}</span>
              {marks.get(i + 1)?.map((m, k) => <span key={k} className="block truncate leading-snug" title={m.name}>{m.name}<br /><Money value={m.amount} className="font-semibold" /></span>)}
            </div>
          ))}
        </div>
        <ul className="m-0 list-none p-0 sm:hidden">{[...marks].sort((a, b) => a[0] - b[0]).flatMap(([d, list]) => list.map((m, k) => <li key={`${d}-${k}`} className="flex min-h-[44px] items-center justify-between gap-3 text-[15px]" style={{ borderTop: '1px solid var(--iven-hair)' }}><span className="min-w-0 truncate"><span className="inline-block w-8 tabular-nums" style={soft}>{d}</span>{m.name}</span><Money value={m.amount} className="font-semibold" /></li>))}</ul>
        {!marks.size && <p className="m-0 text-[15px]" style={soft}>Nothing scheduled.</p>}
      </section>
    </div>
  )
}
