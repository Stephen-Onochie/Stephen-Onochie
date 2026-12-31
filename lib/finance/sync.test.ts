import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { syncConnection } from './sync'

type Row = Record<string, unknown>

/** Just enough of the Supabase client, over arrays, for the sync to run on. */
function fakeDb(tables: Record<string, Row[]>) {
  let ids = 0
  const from = (table: string) => {
    const rows = (tables[table] ??= [])
    const tests: ((r: Row) => boolean)[] = []
    let act: 'read' | 'update' | 'delete' | 'write' = 'read'
    let patch: Row = {}
    let written: Row[] = []
    let window: [number, number] = [0, Infinity]
    let sort: [string, boolean] | null = null
    const run = () => {
      if (act === 'write') return written
      let hit = rows.filter(r => tests.every(t => t(r)))
      if (act === 'update') hit.forEach(r => Object.assign(r, patch))
      if (act === 'delete') tables[table] = rows.filter(r => !hit.includes(r))
      if (sort) hit = [...hit].sort((a, b) => String(a[sort![0]]).localeCompare(String(b[sort![0]])) * (sort![1] ? 1 : -1))
      return hit.slice(window[0], window[1] + 1).map(r => ({ ...r }))
    }
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => (tests.push(r => r[k] === v), q),
      neq: (k: string, v: unknown) => (tests.push(r => r[k] !== v), q),
      in: (k: string, v: unknown[]) => (tests.push(r => v.includes(r[k])), q),
      lt: (k: string, v: string) => (tests.push(r => String(r[k]) < v), q),
      not: (k: string) => (tests.push(r => r[k] != null), q),
      or: () => (tests.push(r => !r.syncing_at), q),
      order: (k: string, o?: { ascending?: boolean }) => ((sort ??= [k, o?.ascending !== false]), q),
      limit: (n: number) => ((window = [0, n - 1]), q),
      range: (a: number, b: number) => ((window = [a, b]), q),
      update: (p: Row) => ((act = 'update'), (patch = p), q),
      delete: () => ((act = 'delete'), q),
      upsert: (input: Row | Row[], o: { onConflict: string }) => {
        act = 'write'
        const keys = o.onConflict.split(',')
        written = [input].flat().map(r => {
          const old = rows.find(x => keys.every(k => x[k] === r[k]))
          if (old) return Object.assign(old, r)
          const made = { id: `new${++ids}`, needs_review: false, plaid_id: null, ...r }
          rows.push(made)
          return made
        })
        return q
      },
      single: () => Promise.resolve({ data: run()[0], error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: run(), error: null }).then(ok),
    }
    return q
  }
  return { from, rpc: () => Promise.resolve({ data: 'token', error: null }) } as unknown as SupabaseClient
}

const account = (id: string, mask: string, current: number) => ({ account_id: id, mask, name: 'Checking', official_name: null, type: 'depository', subtype: 'checking', balances: { current, available: null, limit: null } })
const charge = (id: string, date: string, amount: number, more: Row = {}) => ({
  transaction_id: id, pending_transaction_id: null, account_id: 'p1', amount, date, authorized_date: null, name: 'NOODLE BAR 0042', merchant_name: 'Noodle Bar', pending: false, personal_finance_category: null, ...more,
})
const page = (added: Row[] = [], more: Row = {}) => ({ added, modified: [], removed: [], next_cursor: 'c1', has_more: false, transactions_update_status: 'HISTORICAL_UPDATE_COMPLETE', ...more })

let answers: Record<string, unknown[]>
let calls: { path: string; body: Row }[]
let tables: Record<string, Row[]>
const bad = (error_code: string) => ({ error_code, error_message: error_code })
const sync = () => syncConnection(fakeDb(tables), 'u', 'c')
const txs = () => tables.finance_transactions

beforeEach(() => {
  vi.stubEnv('PLAID_CLIENT_ID', 'id')
  vi.stubEnv('PLAID_SECRET', 'secret')
  calls = []
  answers = { '/accounts/get': [{ accounts: [account('p1', '1111', 250.5)] }] }
  tables = {
    finance_connections: [{ id: 'c', user_id: 'u', item_id: 'i', institution: 'Sample Bank', kind: 'bank', secret_id: 's', cursor: null, status: 'ok', syncing_at: null }],
    finance_accounts: [{ id: 'a', user_id: 'u', name: 'My checking', institution: 'Sample Bank', mask: '1111', kind: 'checking', external_id: null }],
    finance_categories: [{ id: 'food', user_id: 'u', name: 'Dining & Drinks', kind: 'spend' }],
    finance_rules: [],
    finance_transactions: [{ id: 't1', user_id: 'u', account_id: 'a', date: '2026-03-01', amount: -12.5, name: 'Lunch spot', category_id: 'food', sorted_by: 'you', needs_review: false, source: 'import', plaid_id: null, import_key: 'csv|1', note: 'mine' }],
  }
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname
    calls.push({ path, body: JSON.parse(String(init.body)) })
    const list = answers[path] ?? []
    const body = (list.length > 1 ? list.shift() : list[0]) as Row
    return new Response(JSON.stringify(body), { status: body?.error_code ? 400 : 200 })
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('syncConnection', () => {
  it('joins the imported account, keeps his edits and adds only what is new', async () => {
    answers['/transactions/sync'] = [page([charge('x1', '2026-03-02', 12.5), charge('x2', '2026-03-05', 9)])]
    expect(await sync()).toMatchObject({ added: 1, matched: 1, complete: true })
    expect(tables.finance_accounts).toHaveLength(1)
    expect(tables.finance_accounts[0]).toMatchObject({ name: 'My checking', balance: 250.5, external_id: 'p1', import_through: '2026-03-01' })
    expect(txs()[0]).toMatchObject({ name: 'Lunch spot', note: 'mine', category_id: 'food', plaid_id: 'x1' })
    expect(txs()[1]).toMatchObject({ amount: -9, source: 'plaid', name: 'Noodle Bar' })
    expect(tables.finance_connections[0]).toMatchObject({ cursor: 'c1', status: 'ok', syncing_at: null })
  })
  it('changes nothing when the same data comes back', async () => {
    answers['/transactions/sync'] = [page([charge('x1', '2026-03-02', 12.5), charge('x2', '2026-03-05', 9)])]
    await sync()
    expect(await sync()).toMatchObject({ added: 0 })
    expect(txs()).toHaveLength(2)
  })
  it('replaces a pending charge when it posts', async () => {
    answers['/transactions/sync'] = [page([charge('pend', '2026-03-05', 20, { pending: true })]), page([charge('post', '2026-03-06', 24, { pending_transaction_id: 'pend' })], { removed: [{ transaction_id: 'pend' }] })]
    await sync()
    await sync()
    expect(txs().filter(t => t.source === 'plaid')).toEqual([expect.objectContaining({ amount: -24, plaid_id: 'post', pending: false })])
  })
  it('drops a pending charge the bank cancelled', async () => {
    answers['/transactions/sync'] = [page([charge('pend', '2026-03-05', 20, { pending: true })]), page([], { removed: [{ transaction_id: 'pend' }] })]
    await sync()
    await sync()
    expect(txs().map(t => t.id)).toEqual(['t1'])
  })
  it('starts over when the bank changes mid-page', async () => {
    answers['/transactions/sync'] = [page([charge('x2', '2026-03-05', 9)], { has_more: true, next_cursor: 'half' }), bad('TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION'), page([charge('x2', '2026-03-05', 9)])]
    expect(await sync()).toMatchObject({ added: 1 })
    expect(calls.filter(c => c.path === '/transactions/sync').map(c => c.body.cursor)).toEqual([undefined, 'half', undefined])
  })
  it('does not duplicate history when a bank is connected again from scratch', async () => {
    answers['/transactions/sync'] = [page([charge('x1', '2026-03-02', 12.5), charge('x2', '2026-03-05', 9)])]
    await sync()
    answers['/accounts/get'] = [{ accounts: [account('p9', '1111', 100)] }]
    answers['/transactions/sync'] = [page([charge('y1', '2026-03-02', 12.5, { account_id: 'p9' }), charge('y2', '2026-03-05', 9, { account_id: 'p9' }), charge('y3', '2026-03-09', 3, { account_id: 'p9' })])]
    expect(await sync()).toMatchObject({ added: 1, matched: 2 })
    expect(txs()).toHaveLength(3)
  })
  it('asks for a new sign-in, keeps the cursor, and frees the lock', async () => {
    answers['/transactions/sync'] = [bad('ITEM_LOGIN_REQUIRED')]
    tables.finance_connections[0].cursor = 'old'
    expect((await sync()).error).toBeTruthy()
    expect(tables.finance_connections[0]).toMatchObject({ status: 'reconnect', cursor: 'old', syncing_at: null })
  })
  it('stays out of the way of a sync already running', async () => {
    tables.finance_connections[0].syncing_at = 'now'
    expect(await sync()).toMatchObject({ added: 0, complete: false })
    expect(calls).toEqual([])
  })
  it('saves card details, and copes with a bank that has none', async () => {
    const card = { ...account('p1', '1111', 80), type: 'credit', subtype: 'credit card' }
    answers['/accounts/get'] = [{ accounts: [card] }]
    answers['/transactions/sync'] = [page()]
    answers['/liabilities/get'] = [{ liabilities: { credit: [{ account_id: 'p1', aprs: [{ apr_type: 'purchase_apr', apr_percentage: 20.5 }], last_statement_balance: 60, minimum_payment_amount: 25, next_payment_due_date: '2026-04-01' }] } }, bad('PRODUCTS_NOT_SUPPORTED')]
    await sync()
    expect(tables.finance_accounts[0]).toMatchObject({ statement_balance: 60, min_payment: 25, payment_due: '2026-04-01', apr: 20.5 })
    expect((await sync()).error).toBeUndefined()
  })
})
