import type { SupabaseClient } from '@supabase/supabase-js'
import { todayEastern } from '@/lib/dates'
import type { AccountKind } from '@/types/finance'
import { plaid, plaidCategory, PlaidError, plaidKind, type PlaidAccount, type PlaidTransaction } from './plaid'
import { matchAccounts, plaidAmount, plaidDate, reconcile, type OurAccount, type OurTx } from './reconcile'
import { findRule, merchantKey, type Rule } from './rules'

// Runs with the service role, which ignores row security: every query names the user.

export interface Connection {
  id: string
  item_id: string
  institution: string
  kind: 'bank' | 'investment'
  secret_id: string | null
  cursor: string | null
  status: string
}

export interface SyncResult {
  institution: string
  added: number
  matched: number
  /** False while Plaid is still gathering this bank's history. */
  complete: boolean
  error?: string
}

const must = <T>(r: { data: T; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data
}

const NEEDS_LOGIN = /^(ITEM_LOGIN_REQUIRED|PENDING_EXPIRATION|PENDING_DISCONNECT|INVALID_CREDENTIALS|INVALID_MFA|USER_PERMISSION_REVOKED|ACCESS_NOT_GRANTED|ITEM_LOCKED|INVALID_ACCESS_TOKEN|ITEM_NOT_FOUND)$/

export async function tokenFor(db: SupabaseClient, c: Pick<Connection, 'secret_id'>): Promise<string> {
  const token = c.secret_id ? must(await db.rpc('finance_token_read', { p_secret: c.secret_id })) : null
  if (!token) throw new PlaidError('ITEM_NOT_FOUND', 'The saved bank key is missing.')
  return token as string
}

async function pullTransactions(access_token: string, start: string | null) {
  for (let attempt = 0; ; attempt++) {
    try {
      let cursor = start ?? undefined
      const changed: PlaidTransaction[] = []
      const removed: string[] = []
      for (;;) {
        const page = await plaid<{
          added: PlaidTransaction[]; modified: PlaidTransaction[]; removed: { transaction_id: string }[]
          next_cursor: string; has_more: boolean; transactions_update_status?: string
        }>('/transactions/sync', { access_token, cursor, count: 500, options: { include_original_description: true } })
        changed.push(...page.added, ...page.modified)
        removed.push(...page.removed.map(r => r.transaction_id))
        cursor = page.next_cursor || cursor
        if (!page.has_more) return { changed, removed, cursor: cursor ?? null, complete: page.transactions_update_status !== 'NOT_READY' && page.transactions_update_status !== 'INITIAL_UPDATE_COMPLETE' }
      }
    } catch (e) {
      // The bank's data moved while we were paging: start again from the same place.
      if (attempt < 3 && e instanceof PlaidError && e.code === 'TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION') continue
      throw e
    }
  }
}

async function saveAccounts(db: SupabaseClient, userId: string, c: Connection, incoming: PlaidAccount[]) {
  const ours = must(await db.from('finance_accounts').select('id, name, institution, mask, kind, external_id').eq('user_id', userId)) as OurAccount[]
  const matches = matchAccounts(incoming, c.institution, ours)
  const now = new Date().toISOString()
  const ids = new Map<string, string>()
  for (const p of incoming) {
    const mine = matches.get(p.account_id)
    const balance = p.balances.current ?? p.balances.available
    const live = {
      external_id: p.account_id, connection_id: c.id, source: 'plaid', credit_limit: p.type === 'credit' ? p.balances.limit : null,
      ...(p.mask ? { mask: p.mask.slice(-4) } : {}), ...(balance === null ? {} : { balance, balance_at: now }),
    }
    if (mine) {
      let through = {}
      if (mine.external_id !== p.account_id) {
        const last = must(await db.from('finance_transactions').select('date').eq('user_id', userId).eq('account_id', mine.id).order('date', { ascending: false }).limit(1)) as { date: string }[]
        through = { import_through: last[0]?.date ?? null }
        // A fresh connection renames every transaction, so the old ids have to
        // go for these rows to be matched again instead of added again.
        if (mine.external_id) must(await db.from('finance_transactions').update({ plaid_id: null }).eq('user_id', userId).eq('account_id', mine.id).not('plaid_id', 'is', null))
      }
      must(await db.from('finance_accounts').update({ ...live, ...through }).eq('id', mine.id).eq('user_id', userId))
      ids.set(p.account_id, mine.id)
    } else {
      const row = must(await db.from('finance_accounts').upsert(
        { ...live, user_id: userId, key: `plaid|${p.account_id}`, name: p.name || p.official_name || 'Account', institution: c.institution, kind: plaidKind(p) as AccountKind },
        { onConflict: 'user_id,key' }
      ).select('id').single()) as { id: string }
      ids.set(p.account_id, row.id)
    }
    if (balance !== null) must(await db.from('finance_balance_days').upsert({ account_id: ids.get(p.account_id), day: todayEastern(), user_id: userId, balance }, { onConflict: 'account_id,day' }))
  }
  return ids
}

async function saveTransactions(db: SupabaseClient, userId: string, ids: Map<string, string>, changed: PlaidTransaction[], removed: string[]) {
  const [accounts, cats, rules, past] = await Promise.all([
    db.from('finance_accounts').select('id, import_through').eq('user_id', userId),
    db.from('finance_categories').select('id, name, kind').eq('user_id', userId),
    db.from('finance_rules').select('match, rename, category_id').eq('user_id', userId),
    db.from('finance_transactions').select('name, category_id, sorted_by').eq('user_id', userId).not('category_id', 'is', null).eq('needs_review', false)
      .order('date', { ascending: false }).limit(1000),
  ])
  const through = new Map(must(accounts)!.map(a => [a.id as string, a.import_through as string | null]))
  const categories = must(cats)!
  const catId = new Map(categories.map(c => [c.name as string, c.id as string]))
  const transfers = new Set(categories.filter(c => c.kind === 'transfer').map(c => c.id))
  const habit = new Map<string, { name: string; category_id: string }>()
  for (const t of must(past)!) {
    const key = merchantKey(t.name)
    // A store the bank once called a transfer isn't one unless he said so.
    if (!habit.has(key) && (t.sorted_by === 'you' || !transfers.has(t.category_id))) habit.set(key, { name: t.name, category_id: t.category_id })
  }

  let added = 0
  let matched = 0
  const byAccount = new Map<string, PlaidTransaction[]>()
  for (const t of changed) if (ids.has(t.account_id)) byAccount.set(t.account_id, [...(byAccount.get(t.account_id) ?? []), t])
  for (const [plaidId, list] of byAccount) {
    const account_id = ids.get(plaidId)!
    const existing: OurTx[] = []
    for (let from = 0; ; from += 1000) {
      const page = must(await db.from('finance_transactions').select('id, date, amount, source, plaid_id').eq('user_id', userId).eq('account_id', account_id).order('id').range(from, from + 999)) as OurTx[]
      existing.push(...page.map(t => ({ ...t, amount: Number(t.amount) })))
      if (page.length < 1000) break
    }
    // A transaction can be added and modified in one update; the last word wins.
    const latest = [...new Map(list.map(t => [t.transaction_id, t])).values()]
    const plan = reconcile(latest, existing, through.get(account_id) ?? null)
    for (let i = 0; i < plan.updates.length; i += 20) {
      const done = await Promise.all(plan.updates.slice(i, i + 20).map(u => db.from('finance_transactions').update(u.patch).eq('id', u.id).eq('user_id', userId)))
      done.forEach(must)
    }
    matched += plan.updates.length
    const rows = plan.inserts.map(p => {
      const name = (p.merchant_name || p.name || 'Unnamed').slice(0, 200)
      const raw = (p.original_description || p.name || '').slice(0, 300)
      const rule = findRule(must(rules) as Rule[], name, raw)
      const known = habit.get(merchantKey(name))
      const guess = catId.get(plaidCategory(p.personal_finance_category) ?? '')
      const category_id = rule?.category_id ?? known?.category_id ?? guess ?? null
      return {
        user_id: userId, account_id, date: plaidDate(p), amount: plaidAmount(p), raw_name: raw, name: rule?.rename || name, category_id,
        sorted_by: rule?.category_id ? 'rule' : category_id ? 'import' : null, pending: p.pending, source: 'plaid', plaid_id: p.transaction_id, import_key: `plaid|${p.transaction_id}`,
      }
    })
    for (let i = 0; i < rows.length; i += 300) must(await db.from('finance_transactions').upsert(rows.slice(i, i + 300), { onConflict: 'user_id,import_key' }))
    added += rows.length
  }

  for (let i = 0; i < removed.length; i += 50) {
    const gone = removed.slice(i, i + 50)
    must(await db.from('finance_transactions').delete().eq('user_id', userId).eq('source', 'plaid').in('plaid_id', gone))
    // The bank dropped something his file had: let him decide.
    must(await db.from('finance_transactions').update({ plaid_id: null, needs_review: true }).eq('user_id', userId).in('plaid_id', gone))
  }
  return { added, matched }
}

interface CreditLiability {
  account_id: string
  aprs?: { apr_percentage: number; apr_type: string }[]
  last_payment_amount: number | null
  last_payment_date: string | null
  last_statement_balance: number | null
  last_statement_issue_date: string | null
  minimum_payment_amount: number | null
  next_payment_due_date: string | null
}

async function saveCards(db: SupabaseClient, userId: string, access_token: string, ids: Map<string, string>) {
  const { liabilities } = await plaid<{ liabilities: { credit: CreditLiability[] | null } }>('/liabilities/get', { access_token })
  for (const l of liabilities.credit ?? []) {
    const id = ids.get(l.account_id)
    if (id) must(await db.from('finance_accounts').update({
      statement_balance: l.last_statement_balance, statement_date: l.last_statement_issue_date, min_payment: l.minimum_payment_amount, payment_due: l.next_payment_due_date,
      last_payment: l.last_payment_amount, last_payment_date: l.last_payment_date, apr: l.aprs?.find(a => a.apr_type === 'purchase_apr')?.apr_percentage ?? null,
    }).eq('id', id).eq('user_id', userId))
  }
}

async function saveHoldings(db: SupabaseClient, userId: string, access_token: string, ids: Map<string, string>) {
  const r = await plaid<{
    holdings: { account_id: string; security_id: string; quantity: number; institution_price: number | null; institution_value: number | null; cost_basis: number | null }[]
    securities: { security_id: string; ticker_symbol: string | null; name: string | null }[]
  }>('/investments/holdings/get', { access_token })
  const names = new Map(r.securities.map(s => [s.security_id, s]))
  const rows = r.holdings.filter(h => ids.has(h.account_id)).map(h => ({
    account_id: ids.get(h.account_id), security_id: h.security_id, user_id: userId, ticker: names.get(h.security_id)?.ticker_symbol ?? null,
    name: names.get(h.security_id)?.name ?? names.get(h.security_id)?.ticker_symbol ?? 'Holding', quantity: h.quantity, price: h.institution_price,
    value: h.institution_value, cost_basis: h.cost_basis, as_of: todayEastern(),
  }))
  if (rows.length) must(await db.from('finance_holdings').upsert(rows, { onConflict: 'account_id,security_id' }))
  must(await db.from('finance_holdings').delete().eq('user_id', userId).in('account_id', [...ids.values()]).lt('as_of', todayEastern()))
}

/** Codes that mean the bank just doesn't offer that kind of data. */
const NOT_OFFERED = /^(PRODUCTS_NOT_SUPPORTED|PRODUCT_NOT_READY|NO_LIABILITY_ACCOUNTS|NO_INVESTMENT_ACCOUNTS|ADDITIONAL_CONSENT_REQUIRED|PRODUCT_NOT_ENABLED|INVALID_PRODUCT|NO_ACCOUNTS)$/
const ifOffered = async (work: Promise<void>) => {
  try {
    await work
  } catch (e) {
    if (!(e instanceof PlaidError && NOT_OFFERED.test(e.code))) throw e
  }
}

export async function syncConnection(db: SupabaseClient, userId: string, id: string): Promise<SyncResult> {
  const free = new Date(Date.now() - 3 * 60_000).toISOString()
  // Two syncs of one bank at once could add its transactions twice.
  const claimed = must(await db.from('finance_connections').update({ syncing_at: new Date().toISOString() })
    .eq('id', id).eq('user_id', userId).neq('status', 'removed').or(`syncing_at.is.null,syncing_at.lt.${free}`)
    .select('id, item_id, institution, kind, secret_id, cursor, status')) as Connection[]
  const c = claimed[0]
  if (!c) return { institution: '', added: 0, matched: 0, complete: false }
  try {
    const access_token = await tokenFor(db, c)
    const { accounts } = await plaid<{ accounts: PlaidAccount[] }>('/accounts/get', { access_token })
    const ids = await saveAccounts(db, userId, c, accounts)
    let result = { added: 0, matched: 0 }
    let cursor = c.cursor
    let complete = true
    await ifOffered((async () => {
      const pulled = await pullTransactions(access_token, c.cursor)
      result = await saveTransactions(db, userId, ids, pulled.changed, pulled.removed)
      cursor = pulled.cursor
      complete = pulled.complete
    })())
    if (accounts.some(a => a.type === 'credit')) await ifOffered(saveCards(db, userId, access_token, ids))
    if (accounts.some(a => plaidKind(a) === 'investment')) await ifOffered(saveHoldings(db, userId, access_token, ids))
    // The cursor moves only after everything above is saved.
    must(await db.from('finance_connections').update({ cursor, status: 'ok', error: null, last_synced: new Date().toISOString(), syncing_at: null }).eq('id', id))
    return { institution: c.institution, ...result, complete }
  } catch (e) {
    const code = e instanceof PlaidError ? e.code : ''
    const message = e instanceof Error ? e.message : 'Unknown error'
    await db.from('finance_connections').update({ status: NEEDS_LOGIN.test(code) ? 'reconnect' : 'error', error: message.slice(0, 300), syncing_at: null }).eq('id', id)
    return { institution: c.institution, added: 0, matched: 0, complete: true, error: message }
  }
}

export async function syncAll(db: SupabaseClient, userId: string): Promise<SyncResult[]> {
  const list = must(await db.from('finance_connections').select('id').eq('user_id', userId).in('status', ['ok', 'error']).order('last_synced', { nullsFirst: true })) as { id: string }[]
  const out: SyncResult[] = []
  // One at a time, so two banks never decide about the same store at once.
  for (const { id } of list) out.push(await syncConnection(db, userId, id))
  return out
}
