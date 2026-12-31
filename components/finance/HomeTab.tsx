'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { addDaysToDateStr } from '@/lib/dates'
import { billDates, type Book } from '@/lib/finance/book'
import { dailyInsight } from '@/lib/finance/coach'
import { addCadence, billName, daysInMonth, monthOf, monthTotals, runningTotal, safeToSpend, shiftMonth } from '@/lib/finance/insights'
import type { AccountKind, FinanceAccount } from '@/types/finance'
import { Bar, PaceChart } from './charts'
import { Money, button, card, field, fieldClass, messageOf, primary, secondary, soft } from './ui'

const GROUPS: { label: string; kinds: AccountKind[] }[] = [
  { label: 'Cash', kinds: ['checking', 'cash'] },
  { label: 'Cards', kinds: ['credit'] },
  { label: 'Savings', kinds: ['savings'] },
  { label: 'Locked savings', kinds: ['cd'] },
  { label: 'Investments', kinds: ['investment'] },
  { label: 'Other', kinds: ['property', 'loan', 'other'] },
]
const KIND_NAMES: Record<AccountKind, string> = {
  checking: 'Checking', cash: 'Cash', credit: 'Credit card', savings: 'Savings', cd: 'CD', investment: 'Investment', property: 'Property', loan: 'Loan', other: 'Other',
}
/** What an account adds to net worth. Card and loan balances are typed as what's owed. */
const worth = (a: FinanceAccount) => (a.balance ?? 0) * (a.kind === 'credit' || a.kind === 'loan' ? -1 : 1)
const nice = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

function AccountRow({ account, onSave }: { account: FinanceAccount; onSave: (patch: Record<string, unknown>) => Promise<void> }) {
  const [open, setOpen] = useState(false)
  const [balance, setBalance] = useState(account.balance?.toString() ?? '')
  const [kind, setKind] = useState(account.kind)
  const [business, setBusiness] = useState(account.business)
  const [error, setError] = useState<string | null>(null)
  return (
    <li style={{ borderTop: '1px solid var(--iven-hair)' }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-[52px] w-full items-center justify-between gap-3 py-1.5 text-left">
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold">{account.name}{account.business && ' (business)'}</span>
          <span className="block truncate text-[13px]" style={soft}>
            {account.institution}{account.connection_id && ' · live'}{account.kind === 'credit' && account.credit_limit && account.balance !== null ? ` · ${Math.round((Math.max(0, account.balance) / account.credit_limit) * 100)}% of limit` : ''}{account.balance_at && ` · as of ${new Date(account.balance_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/New_York' })}`}
          </span>
        </span>
        {account.balance === null ? <span className="shrink-0 text-[14px] underline">Add balance</span> : <Money value={-Math.abs(account.balance)} className="text-[15px] font-semibold" />}
      </button>
      {open && (
        <form className="grid gap-3 pb-4 sm:grid-cols-2" onSubmit={async e => {
          e.preventDefault()
          const n = Number(balance.replace(/[$,\s]/g, ''))
          if (balance.trim() && !Number.isFinite(n)) return setError('Type the balance as a number, like 1240.50.')
          try {
            await onSave({ kind, business, ...(balance.trim() ? { balance: Math.round(n * 100) / 100, balance_at: new Date().toISOString() } : { balance: null, balance_at: null }) })
            setOpen(false)
          } catch (err) {
            setError(messageOf(err))
          }
        }}>
          <label className="grid gap-1 text-[14px]">{kind === 'credit' || kind === 'loan' ? 'What you owe' : 'Balance'}<input id={`bal-${account.id}`} inputMode="decimal" value={balance} onChange={e => setBalance(e.target.value)} className={fieldClass} style={field} /></label>
          <label className="grid gap-1 text-[14px]">Type<select value={kind} onChange={e => setKind(e.target.value as AccountKind)} className={fieldClass} style={field}>{Object.entries(KIND_NAMES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label className="flex min-h-[44px] items-center gap-2.5 text-[15px] sm:col-span-2"><input type="checkbox" className="h-5 w-5" checked={business} onChange={e => setBusiness(e.target.checked)} />Business account, keep it out of my numbers</label>
          <button className={`${button} justify-self-start`} style={primary}>Save</button>
          {error && <p role="alert" className="m-0 text-[14px] sm:col-span-2" style={{ color: 'var(--iven-late)' }}>{error}</p>}
        </form>
      )}
    </li>
  )
}

export default function HomeTab({ book, today, supabase, onChanged, go }: { book: Book; today: string; supabase: SupabaseClient; onChanged: () => void; go: (tab: string) => void }) {
  const [why, setWhy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const month = monthOf(today)
  const day = Number(today.slice(8))
  const now = monthTotals(book.txs, book.kinds, month, day)
  const last = monthTotals(book.txs, book.kinds, shiftMonth(month, -1))
  const lastSoFar = runningTotal(last.byDay)[Math.min(day, last.byDay.length) - 1] ?? 0
  const mine = book.accounts.filter(a => !a.business && a.included)
  const known = mine.filter(a => a.balance !== null)
  const total = known.reduce((n, a) => n + worth(a), 0)
  const usable = known.filter(a => ['checking', 'cash', 'savings', 'credit'].includes(a.kind)).reduce((n, a) => n + worth(a), 0)
  const cashAccounts = mine.filter(a => a.kind === 'checking' || a.kind === 'cash')
  const cards = mine.filter(a => a.kind === 'credit')
  const missing = [...cashAccounts, ...cards].filter(a => a.balance === null)
  const live = book.bills.filter(b => b.status !== 'dismissed')
  const safe = safeToSpend({
    cash: cashAccounts.reduce((n, a) => n + (a.balance ?? 0), 0),
    owedOnCards: cards.reduce((n, a) => n + (a.balance ?? 0), 0),
    bills: live, paychecks: book.paychecks, txs: book.txs, kinds: book.kinds,
    investCategoryIds: new Set(book.categories.filter(c => /^invest/i.test(c.name)).map(c => c.id)),
    investPct: book.settings.invest_pct, cushion: book.settings.cushion, today,
  })
  const soon = addDaysToDateStr(today, 13)
  const upcoming = [
    ...live.flatMap(b => billDates(b.next, b.cadence, today, soon, addCadence).map(date => ({ date, name: b.name, amount: -b.amount, id: `${b.key}${date}` }))),
    ...book.paychecks.flatMap(p => billDates(p.next, p.cadence, today, soon, addCadence).map(date => ({ date, name: `${billName(p.name)} paycheck`, amount: p.amount, id: `${p.key}${date}` }))),
  ].sort((a, b) => a.date.localeCompare(b.date))
  const capped = book.categories.filter(c => c.monthly_cap)
  const waiting = book.review + book.unsorted
  const insight = dailyInsight(book, today)

  const broken = book.connections.filter(c => c.status === 'reconnect' || c.status === 'error' || (c.status === 'ok' && c.last_synced && Date.now() - Date.parse(c.last_synced) > 26 * 3600_000))
  const due = book.accounts.filter(a => a.kind === 'credit' && a.payment_due && a.payment_due >= today && a.payment_due <= soon && (a.statement_balance ?? 0) > 0)

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      {broken.length > 0 && (
        <section className="flex flex-wrap items-center justify-between gap-3 p-5 lg:col-span-2" style={{ ...card, borderColor: 'var(--iven-late)' }}>
          <p className="m-0 text-[15px]"><strong>{broken.map(c => c.institution).join(', ')}</strong> stopped updating, so these numbers may be old.</p>
          <button type="button" className={button} style={primary} onClick={() => go('banks')}>Fix it</button>
        </section>
      )}
      <section className="p-5" style={card}>
        <h2 className="m-0 text-[15px] font-semibold" style={soft}>Safe to spend{safe.payday ? ` until ${nice(safe.payday)}` : ' this month'}</h2>
        {missing.length ? (
          <p className="mb-0 mt-2 text-[15px] leading-relaxed">Add balances for {missing.map(a => a.name).join(', ')} below, and this will show what’s really yours to spend.</p>
        ) : (
          <>
            <p className="my-1 text-[38px] font-bold leading-tight" style={safe.value < 0 ? { color: 'var(--iven-late)' } : undefined}><Money value={-Math.abs(safe.value)} />{safe.value < 0 && ' short'}</p>
            <p className="m-0 text-[15px]" style={soft}>{safe.value > 0 ? <>About <Money value={-safe.value / safe.days} /> a day.</> : 'Hold off on extras until payday, or move some savings over.'}{' '}
              <button type="button" className="min-h-[32px] underline" aria-expanded={why} onClick={() => setWhy(!why)}>{why ? 'Hide the math' : 'Show the math'}</button></p>
            {why && <dl className="mb-0 mt-3 text-[15px]">{safe.parts.map(p => <div key={p.label} className="flex justify-between py-1.5" style={{ borderTop: '1px solid var(--iven-hair)' }}><dt>{p.label}</dt><dd className="m-0">{p.amount < 0 && '−'}<Money value={-Math.abs(p.amount)} /></dd></div>)}</dl>}
          </>
        )}
      </section>

      <section className="p-5" style={card}>
        <h2 className="m-0 text-[15px] font-semibold" style={soft}>Net worth</h2>
        <p className="my-1 text-[38px] font-bold leading-tight">{total < 0 && '−'}<Money value={-Math.abs(total)} /></p>
        <p className="m-0 text-[15px]" style={soft}>{usable < 0 && '−'}<Money value={-Math.abs(usable)} /> usable now: cash and savings, minus cards.</p>
        {known.length < mine.length && <p className="mb-0 mt-1 text-[14px]" style={{ color: 'var(--iven-warn)' }}>{mine.length - known.length} accounts have no balance yet, so this is incomplete.</p>}
      </section>

      <section className="p-5 lg:col-span-2" style={card}>
        <h2 className="m-0 text-[18px] font-bold"><Money value={-now.spend} /> spent this month</h2>
        <p className="mb-3 mt-1 text-[15px]" style={soft}><Money value={-Math.abs(now.spend - lastSoFar)} /> {now.spend <= lastSoFar ? 'less' : 'more'} than last month by this day.</p>
        <PaceChart now={runningTotal(now.byDay.slice(0, day))} before={runningTotal(last.byDay)} days={Math.max(daysInMonth(month), last.byDay.length)} />
      </section>

      {insight && (
        <section className="p-5" style={{ ...card, background: 'var(--iven-text)', color: 'var(--iven-bg)' }}>
          <h2 className="m-0 text-[18px] font-bold leading-snug">{insight.title}</h2>
          <p className="mb-0 mt-1.5 text-[15px] leading-relaxed">{insight.body}</p>
        </section>
      )}
      {(waiting > 0 || book.doubles.length > 0) && (
        <section className="p-5" style={card}>
          <h2 className="m-0 text-[18px] font-bold">Needs you</h2>
          <p className="mb-3 mt-1.5 text-[15px]" style={soft}>{[book.doubles.length > 0 && `${book.doubles.length} purchases look counted twice`, book.unsorted > 0 && `${book.unsorted} aren’t sorted`, book.review > 0 && `${book.review} need your call`].filter(Boolean).join(', ')}.</p>
          <button type="button" className={button} style={primary} onClick={() => go('review')}>Clean up</button>
        </section>
      )}

      <section className="p-5" style={card}>
        <h2 className="m-0 mb-2 text-[18px] font-bold">Next two weeks</h2>
        {due.map(a => (
          <p key={a.id} className="m-0 py-2 text-[15px]" style={{ borderTop: '1px solid var(--iven-hair)' }}><strong>{a.name} payment</strong> due {nice(a.payment_due!)}: <Money value={-a.statement_balance!} /> statement{a.min_payment ? <>, <Money value={-a.min_payment} /> minimum</> : ''}</p>
        ))}
        {!upcoming.length ? <p className="m-0 text-[15px]" style={soft}>Nothing due.</p> : (
          <ul className="m-0 list-none p-0">{upcoming.map(u => (
            <li key={u.id} className="flex min-h-[44px] items-center justify-between gap-3 text-[15px]" style={{ borderTop: '1px solid var(--iven-hair)' }}>
              <span className="min-w-0 truncate"><span className="inline-block w-[92px] tabular-nums" style={soft}>{nice(u.date)}</span> {u.name}</span><Money value={u.amount} className="font-semibold" />
            </li>
          ))}</ul>
        )}
      </section>

      <section className="p-5" style={card}>
        <h2 className="m-0 mb-2 text-[18px] font-bold">Budget</h2>
        {!capped.length ? <><p className="mb-3 mt-0 text-[15px]" style={soft}>No limits set yet.</p><button type="button" className={button} style={secondary} onClick={() => go('budget')}>Set your limits</button></> : capped.map(c => {
          const spent = now.byCategory.get(c.id) ?? 0
          const over = spent > c.monthly_cap!
          return <div key={c.id} className="py-2"><div className="mb-1 flex justify-between gap-3 text-[15px]"><span>{c.name}</span><span><Money value={-Math.abs(c.monthly_cap! - spent)} /> {over ? 'over' : 'left'}</span></div><Bar value={spent} max={c.monthly_cap!} over={over} /></div>
        })}
      </section>

      <section className="p-5 lg:col-span-2" style={card}>
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="m-0 text-[18px] font-bold">Accounts</h2><span className="flex flex-wrap gap-2"><button type="button" className={button} style={primary} onClick={() => go('banks')}>Connect a bank</button><button type="button" className={button} style={secondary} onClick={() => setAdding(!adding)}>{adding ? 'Close' : 'Add by hand'}</button></span></div>
        {adding && (
          <form className="mt-3 grid gap-3 sm:grid-cols-3" onSubmit={async e => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            const name = String(f.get('name')).trim()
            const n = Number(String(f.get('balance')).replace(/[$,\s]/g, ''))
            if (!name || !Number.isFinite(n)) return setError('Give it a name and a number for the balance.')
            const { error } = await supabase.from('finance_accounts').insert({ key: `manual|${name.toLowerCase()}`, name, kind: String(f.get('kind')), source: 'manual', balance: n, balance_at: new Date().toISOString() })
            if (error) return setError(error.code === '23505' ? 'You already have an account with that name.' : error.message)
            setError(null)
            setAdding(false)
            onChanged()
          }}>
            <label className="grid gap-1 text-[14px]">Name<input id="new-account" name="name" maxLength={120} className={fieldClass} style={field} /></label>
            <label className="grid gap-1 text-[14px]">Type<select name="kind" defaultValue="investment" className={fieldClass} style={field}>{Object.entries(KIND_NAMES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
            <label className="grid gap-1 text-[14px]">Balance, or what you owe<input name="balance" inputMode="decimal" className={fieldClass} style={field} /></label>
            <button className={`${button} justify-self-start`} style={primary}>Add</button>
          </form>
        )}
        {error && <p role="alert" className="text-[14px]" style={{ color: 'var(--iven-late)' }}>{error}</p>}
        <div className="mt-3 grid gap-x-8 gap-y-5 md:grid-cols-2">
          {GROUPS.map(g => ({ ...g, list: book.accounts.filter(a => g.kinds.includes(a.kind)) })).filter(g => g.list.length).map(g => (
            <div key={g.label}><h3 className="m-0 mb-1 text-[14px] font-semibold" style={soft}>{g.label}</h3>
              <ul className="m-0 list-none p-0">{g.list.map(a => <AccountRow key={a.id} account={a} onSave={async patch => {
                const { error } = await supabase.from('finance_accounts').update(patch).eq('id', a.id)
                if (error) throw error
                onChanged()
              }} />)}</ul></div>
          ))}
        </div>
      </section>
    </div>
  )
}
