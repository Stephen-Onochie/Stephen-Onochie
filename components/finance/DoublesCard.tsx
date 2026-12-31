'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Double } from '@/lib/finance/doubles'
import type { FinanceAccount } from '@/types/finance'
import { Money, button, card, primary, secondary, soft } from './ui'

export default function DoublesCard({ supabase, doubles, accounts, onChanged }: { supabase: SupabaseClient; doubles: Double[]; accounts: FinanceAccount[]; onChanged: () => void }) {
  const [skip, setSkip] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const chosen = doubles.filter(d => !skip.has(d.extras[0].id))
  const extras = chosen.flatMap(d => d.extras)
  const account = (id: string | null) => accounts.find(a => a.id === id)?.name ?? 'your bank'

  async function apply() {
    setBusy(true)
    const ids = extras.map(t => t.id)
    for (let i = 0; i < ids.length; i += 50) {
      const { error } = await supabase.from('finance_transactions').update({ ignored: true }).in('id', ids.slice(i, i + 50))
      if (error) {
        setMessage(error.message)
        break
      }
    }
    setBusy(false)
    onChanged()
  }

  return (
    <section className="p-5" style={card}>
      <h2 className="m-0 text-[18px] font-bold">{doubles.length} purchases look counted more than once</h2>
      <p className="mb-3 mt-1.5 text-[15px] leading-relaxed" style={soft}>
        PayPal or Venmo lists the purchase, sometimes twice, and then your bank lists the money leaving to pay for it. This keeps one copy of each and leaves the extra <Money value={extras.reduce((n, t) => n + t.amount, 0)} /> out of your totals. Nothing is deleted.
      </p>
      <button type="button" className={button} style={primary} disabled={busy || !extras.length} onClick={apply}>{busy ? 'Fixing…' : `Leave out ${extras.length} extra copies`}</button>
      {message && <p role="alert" className="text-[14px]" style={{ color: 'var(--iven-late)' }}>{message}</p>}
      <details className="mt-2"><summary className="flex min-h-[44px] cursor-pointer items-center text-[15px] font-semibold">See each one</summary>
        <ul className="m-0 list-none p-0">{doubles.map(d => {
          const id = d.extras[0].id
          const off = skip.has(id)
          return (
            <li key={id} className="flex items-center justify-between gap-3 py-2 text-[15px]" style={{ borderTop: '1px solid var(--iven-hair)', opacity: off ? 0.6 : 1 }}>
              <span className="min-w-0"><span className="block truncate font-semibold">{d.extras[0].name}</span><span className="block text-[13px]" style={soft}>{d.extras[0].date}, <Money value={d.keep.amount} />. {d.why === 'both' ? `Keeps the ${account(d.keep.account_id)} copy` : `Listed ${d.extras.length + 1} times in ${account(d.keep.account_id)}`}</span></span>
              <button type="button" className={button} style={secondary} onClick={() => setSkip(s => { const n = new Set(s); if (off) n.delete(id); else n.add(id); return n })}>{off ? 'Include' : 'Skip'}</button>
            </li>
          )
        })}</ul>
      </details>
    </section>
  )
}
