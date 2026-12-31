'use client'

import { useState } from 'react'
import type { FinanceAccount, FinanceCategory, FinanceTransaction } from '@/types/finance'
import { Money, button, field, fieldClass, messageOf, post, primary, secondary, soft } from './ui'

export function CategorySelect({ categories, value, onChange, id, empty = 'Not sorted', withNone = false }: {
  categories: FinanceCategory[]
  value: string
  onChange: (id: string) => void
  id: string
  empty?: string
  /** Adds a choice for transactions with no category. */
  withNone?: boolean
}) {
  const groups = [['spend', 'Spending'], ['income', 'Income'], ['transfer', 'Transfers (not counted)']] as const
  return (
    <select id={id} value={value} onChange={e => onChange(e.target.value)} className={fieldClass} style={field}>
      <option value="">{empty}</option>
      {withNone && <option value="none">Not sorted</option>}
      {groups.map(([kind, label]) => (
        <optgroup key={kind} label={label}>
          {categories.filter(c => c.kind === kind).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </optgroup>
      ))}
    </select>
  )
}

export default function TransactionRow({ tx, categories, account, showDate, startOpen = false, onSaved }: {
  tx: FinanceTransaction
  categories: FinanceCategory[]
  account?: FinanceAccount
  showDate?: boolean
  startOpen?: boolean
  onSaved: () => void
}) {
  const [open, setOpen] = useState(startOpen)
  const [name, setName] = useState(tx.name)
  const [category, setCategory] = useState(tx.category_id ?? '')
  const [note, setNote] = useState(tx.note)
  const [tags, setTags] = useState(tx.tags.join(', '))
  const [ignored, setIgnored] = useState(tx.ignored)
  const [always, setAlways] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const current = categories.find(c => c.id === tx.category_id)
  const id = (s: string) => `${s}-${tx.id}`

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await post('/api/finance/review', {
        id: tx.id, category_id: category || null, name: name.trim() || tx.name, note, ignored,
        always: always && !!category, tags: tags.split(',').map(t => t.trim().slice(0, 40)).filter(Boolean).slice(0, 20),
      })
      setOpen(false)
      onSaved()
    } catch (err) {
      setError(messageOf(err))
    }
    setBusy(false)
  }

  return (
    <li style={{ borderTop: '1px solid var(--iven-hair)' }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)} className="flex min-h-[60px] w-full items-center gap-3 py-2.5 text-left" style={{ opacity: tx.ignored ? 0.6 : 1 }}>
        <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ background: current?.color ?? 'transparent', border: '1.5px solid var(--iven-muted)' }} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{tx.name}</span>
          <span className="block truncate text-[13px]" style={soft}>
            {[showDate && tx.date, current?.name ?? 'Not sorted', account && `${account.name}${account.mask ? ` ${account.mask}` : ''}`, tx.pending && 'Pending', tx.ignored && 'Left out of totals', ...tx.tags.map(t => `#${t}`)].filter(Boolean).join(' · ')}
          </span>
        </span>
        <Money value={tx.amount} className="text-[15px] font-semibold" />
      </button>
      {open && (
        <form onSubmit={save} className="grid gap-3 pb-5 sm:grid-cols-2">
          <label className="grid gap-1 text-[14px]" htmlFor={id('cat')}>Category<CategorySelect id={id('cat')} categories={categories} value={category} onChange={setCategory} /></label>
          <label className="grid gap-1 text-[14px]">Name<input value={name} maxLength={200} onChange={e => setName(e.target.value)} className={fieldClass} style={field} /></label>
          <label className="grid gap-1 text-[14px]">Tags, separated by commas<input value={tags} onChange={e => setTags(e.target.value)} className={fieldClass} style={field} /></label>
          <label className="grid gap-1 text-[14px]">Note<input value={note} maxLength={1000} onChange={e => setNote(e.target.value)} className={fieldClass} style={field} /></label>
          <label className="flex min-h-[44px] items-center gap-2.5 text-[15px]"><input type="checkbox" className="h-5 w-5" checked={always} disabled={!category} onChange={e => setAlways(e.target.checked)} />Always do this for this store</label>
          <label className="flex min-h-[44px] items-center gap-2.5 text-[15px]"><input type="checkbox" className="h-5 w-5" checked={ignored} onChange={e => setIgnored(e.target.checked)} />Leave out of totals</label>
          {tx.raw_name && tx.raw_name !== tx.name && <p className="m-0 break-words text-[13px] sm:col-span-2" style={soft}>Bank text: {tx.raw_name}</p>}
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" className={button} style={primary} disabled={busy}>{busy ? 'Saving…' : tx.needs_review ? 'Looks right' : 'Save'}</button>
            <button type="button" className={button} style={secondary} onClick={() => setOpen(false)}>Close</button>
          </div>
          {error && <p role="alert" className="m-0 text-[14px] sm:col-span-2" style={{ color: 'var(--iven-late)' }}>{error}</p>}
        </form>
      )}
    </li>
  )
}
