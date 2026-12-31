import type { AccountKind } from '@/types/finance'
import { addDaysToDateStr } from '@/lib/dates'
import { daysBetween } from './insights'
import { plaidKind, type PlaidAccount, type PlaidTransaction } from './plaid'

export interface OurAccount {
  id: string
  name: string
  institution: string
  mask: string
  kind: AccountKind
  external_id: string | null
}

const firstWord = (s: string) => s.toLowerCase().replace(/^(the|bank of)\s+/, '').match(/[a-z]+/)?.[0] ?? ''

/**
 * Finds which existing account a bank's account is, so its imported history
 * carries on instead of starting a second copy.
 */
export function matchAccounts(incoming: PlaidAccount[], institution: string, ours: OurAccount[]): Map<string, OurAccount | null> {
  const current = new Set(incoming.map(a => a.account_id))
  const free = new Set(ours.filter(a => !a.external_id || !current.has(a.external_id)))
  const out = new Map<string, OurAccount | null>()
  const take = (p: PlaidAccount, a: OurAccount | undefined) => {
    if (!a) return
    free.delete(a)
    out.set(p.account_id, a)
  }
  const sameBank = (a: OurAccount) => firstWord(a.institution) === firstWord(institution)
  for (const p of incoming) take(p, ours.find(a => a.external_id === p.account_id))
  for (const p of incoming) if (!out.has(p.account_id) && p.mask) take(p, [...free].find(a => a.mask === p.mask && sameBank(a)))
  for (const p of incoming) {
    if (out.has(p.account_id)) continue
    // Without a matching number, accept only a single account of the same type.
    const roth = (s: string) => /roth/i.test(s)
    const label = `${p.name} ${p.official_name ?? ''} ${p.subtype ?? ''}`
    const same = [...free].filter(a => sameBank(a) && !a.mask && a.kind === plaidKind(p) && roth(a.name) === roth(label))
    if (same.length === 1) take(p, same[0])
    else out.set(p.account_id, null)
  }
  return out
}

export interface OurTx {
  id: string
  date: string
  amount: number
  source: string
  plaid_id: string | null
}

export interface Reconciled {
  updates: { id: string; patch: Record<string, unknown> }[]
  inserts: PlaidTransaction[]
  /** Older than the imported file covers well, so the file is trusted. */
  skipped: number
}

export const plaidDate = (t: PlaidTransaction) => t.authorized_date ?? t.date
/** Plaid counts money out as positive; we store it negative. */
export const plaidAmount = (t: PlaidTransaction) => (t.amount === 0 ? 0 : -Math.round(t.amount * 100) / 100)

/**
 * Lines up one account's Plaid transactions with what's already here. A match
 * keeps his names, categories and notes. Pending charges become the posted one.
 */
export function reconcile(incoming: PlaidTransaction[], existing: OurTx[], importThrough: string | null): Reconciled {
  const out: Reconciled = { updates: [], inserts: [], skipped: 0 }
  const byPlaid = new Map(existing.filter(t => t.plaid_id).map(t => [t.plaid_id!, t]))
  const open = new Set(existing.filter(t => !t.plaid_id))
  for (const p of [...incoming].sort((a, b) => plaidDate(a).localeCompare(plaidDate(b)))) {
    const amount = plaidAmount(p)
    const known = byPlaid.get(p.transaction_id) ?? (p.pending_transaction_id ? byPlaid.get(p.pending_transaction_id) : undefined)
    if (known) {
      out.updates.push({ id: known.id, patch: { plaid_id: p.transaction_id, amount, pending: p.pending, ...(known.source === 'plaid' ? { date: plaidDate(p) } : {}) } })
      continue
    }
    if (importThrough) {
      const near = [...open]
        .filter(t => t.amount === amount)
        .map(t => ({ t, gap: Math.min(Math.abs(daysBetween(t.date, p.date)), Math.abs(daysBetween(t.date, plaidDate(p)))) }))
        .filter(x => x.gap <= 5)
        .sort((a, b) => a.gap - b.gap)[0]
      if (near) {
        open.delete(near.t)
        out.updates.push({ id: near.t.id, patch: { plaid_id: p.transaction_id, pending: p.pending } })
        continue
      }
      if (plaidDate(p) < addDaysToDateStr(importThrough, -10)) {
        out.skipped++
        continue
      }
    }
    out.inserts.push(p)
  }
  return out
}
