'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Book } from '@/lib/finance/book'
import { colorFor } from '@/lib/finance/categories'
import { daysInMonth, monthOf, monthTotals, threeMonthAverage } from '@/lib/finance/insights'
import { Bar } from './charts'
import { Money, button, card, field, fieldClass, messageOf, primary, secondary, soft } from './ui'

const num = (s: string) => {
  const n = Number(s.replace(/[$,\s]/g, ''))
  return s.trim() && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null
}

export default function BudgetTab({ book, today, supabase, onChanged }: { book: Book; today: string; supabase: SupabaseClient; onChanged: () => void }) {
  const month = monthOf(today)
  const day = Number(today.slice(8))
  const now = monthTotals(book.txs, book.kinds, month)
  const avg = threeMonthAverage(book.txs, book.kinds, month)
  const [caps, setCaps] = useState<Record<string, string>>({})
  const [pct, setPct] = useState(String(book.settings.invest_pct))
  const [cushion, setCushion] = useState(String(book.settings.cushion))
  const [fresh, setFresh] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const income = avg?.income ?? now.income
  const invest = (income * book.settings.invest_pct) / 100
  const spend = book.categories.filter(c => c.kind === 'spend')
  const valueOf = (id: string, cap: number | null) => caps[id] ?? (cap?.toString() ?? '')
  const planned = spend.reduce((n, c) => n + (num(valueOf(c.id, c.monthly_cap)) ?? 0), 0)
  const rows = [...spend].sort((a, b) => Number(!!b.monthly_cap) - Number(!!a.monthly_cap) || (avg?.byCategory.get(b.id) ?? 0) - (avg?.byCategory.get(a.id) ?? 0))
  const left = daysInMonth(month) - day

  async function run(work: () => Promise<void>, done: string) {
    setBusy(true)
    setMessage(null)
    try {
      await work()
      setMessage(done)
      onChanged()
    } catch (e) {
      setMessage(messageOf(e))
    }
    setBusy(false)
  }

  return (
    <div className="flex max-w-[860px] flex-col gap-4">
      <section className="p-5" style={card}>
        <h2 className="m-0 text-[18px] font-bold">Pay yourself first</h2>
        <p className="mb-4 mt-1.5 text-[15px] leading-relaxed" style={soft}>
          <Money value={-income} /> usually comes in each month. At {book.settings.invest_pct}%, <Money value={-invest} /> goes to investing, which leaves <Money value={-Math.max(0, income - invest)} />. Your limits below add up to <Money value={-planned} />.
        </p>
        <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={e => {
          e.preventDefault()
          const p = num(pct)
          const c = num(cushion)
          if (p === null || p > 100 || c === null) return setMessage('Use a percent from 0 to 100, and a dollar amount for the cushion.')
          run(async () => {
            const { error } = await supabase.from('finance_settings').upsert({ user_id: (await supabase.auth.getUser()).data.user!.id, invest_pct: p, cushion: c })
            if (error) throw error
          }, 'Saved.')
        }}>
          <label className="grid gap-1 text-[14px]">Percent of paychecks to invest<input id="invest-pct" inputMode="decimal" value={pct} onChange={e => setPct(e.target.value)} className={fieldClass} style={field} /></label>
          <label className="grid gap-1 text-[14px]">Always keep in checking<input id="cushion" inputMode="decimal" value={cushion} onChange={e => setCushion(e.target.value)} className={fieldClass} style={field} /></label>
          <button className={button} style={secondary} disabled={busy}>Save</button>
        </form>
      </section>

      <form className="p-5" style={card} onSubmit={e => {
        e.preventDefault()
        const edits = Object.entries(caps)
        if (edits.some(([, v]) => v.trim() && num(v) === null)) return setMessage('Limits need to be dollar amounts.')
        run(async () => {
          for (const [id, v] of edits) {
            const { error } = await supabase.from('finance_categories').update({ monthly_cap: num(v) || null }).eq('id', id)
            if (error) throw error
          }
          setCaps({})
        }, 'Limits saved.')
      }}>
        <h2 className="m-0 text-[18px] font-bold">Monthly limits</h2>
        <p className="mb-2 mt-1.5 text-[15px]" style={soft}>Leave one blank for no limit. {left > 0 ? `${left} days left this month.` : 'Last day of the month.'}</p>
        <ul className="m-0 list-none p-0">
          {rows.map(c => {
            const spent = now.byCategory.get(c.id) ?? 0
            const cap = c.monthly_cap
            const over = cap !== null && spent > cap
            return (
              <li key={c.id} className="py-3" style={{ borderTop: '1px solid var(--iven-hair)' }}>
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor={`cap-${c.id}`} className="min-w-0"><span className="block truncate text-[15px] font-semibold">{c.name}</span>
                    <span className="block text-[13px]" style={soft}><Money value={-spent} /> this month, usually <Money value={-(avg?.byCategory.get(c.id) ?? 0)} /></span></label>
                  <span className="flex w-[130px] shrink-0 items-center gap-1.5 text-[15px]">$<input id={`cap-${c.id}`} inputMode="decimal" placeholder="None" value={valueOf(c.id, cap)} onChange={e => setCaps({ ...caps, [c.id]: e.target.value })} className={fieldClass} style={field} /></span>
                </div>
                {cap !== null && <div className="mt-2"><Bar value={spent} max={cap} over={over} /><p className="mb-0 mt-1 text-[13px]" style={over ? { color: 'var(--iven-late)' } : soft}>{over ? <><Money value={-(spent - cap)} /> over</> : <><Money value={-(cap - spent)} /> left{left > 0 && <>, about <Money value={-(cap - spent) / left} /> a day</>}</>}</p></div>}
              </li>
            )
          })}
        </ul>
        {Object.keys(caps).length > 0 && <button className={`${button} sticky bottom-24 mt-3 sm:bottom-4`} style={primary} disabled={busy}>Save limits</button>}
      </form>

      <form className="flex flex-wrap items-end gap-3 p-5" style={card} onSubmit={e => {
        e.preventDefault()
        const name = fresh.trim()
        if (!name) return
        run(async () => {
          const { error } = await supabase.from('finance_categories').insert({ name, kind: 'spend', color: colorFor(name) })
          if (error) throw new Error(error.code === '23505' ? 'You already have that category.' : error.message)
          setFresh('')
        }, `Added ${name}. In Transactions, move one of its purchases there and check “Always do this for this store.”`)
      }}>
        <label className="grid flex-1 gap-1 text-[14px]" style={{ minWidth: 200 }}>Add a category<input id="new-category" value={fresh} maxLength={60} placeholder="Amazon" onChange={e => setFresh(e.target.value)} className={fieldClass} style={field} /></label>
        <button className={button} style={secondary} disabled={busy || !fresh.trim()}>Add</button>
      </form>
      {message && <p role="status" className="m-0 text-[15px]">{message}</p>}
    </div>
  )
}
