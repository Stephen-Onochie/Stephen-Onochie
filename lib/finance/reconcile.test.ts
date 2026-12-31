import { describe, expect, it } from 'vitest'
import { plaidCategory, plaidKind, type PlaidAccount, type PlaidTransaction } from './plaid'
import { matchAccounts, reconcile, type OurAccount, type OurTx } from './reconcile'

const p = (id: string, date: string, amount: number, more: Partial<PlaidTransaction> = {}): PlaidTransaction => ({
  transaction_id: id, pending_transaction_id: null, account_id: 'x', amount, date, authorized_date: null, name: 'Shop', merchant_name: null, pending: false, personal_finance_category: null, ...more,
})
const row = (id: string, date: string, amount: number, more: Partial<OurTx> = {}): OurTx => ({ id, date, amount, source: 'import', plaid_id: null, ...more })

describe('reconcile', () => {
  it('matches imported rows, adds newer ones and trusts the file for older gaps', () => {
    const r = reconcile([p('a', '2026-03-03', 12.5), p('b', '2026-03-20', 8), p('c', '2026-01-01', 99)], [row('1', '2026-03-01', -12.5)], '2026-03-15')
    expect(r.updates).toEqual([{ id: '1', patch: { plaid_id: 'a', pending: false } }])
    expect(r.inserts.map(t => t.transaction_id)).toEqual(['b'])
    expect(r.skipped).toBe(1)
  })
  it('pairs twin purchases one to one', () => {
    const r = reconcile([p('a', '2026-03-03', 5), p('b', '2026-03-03', 5), p('c', '2026-03-03', 5)], [row('1', '2026-03-03', -5), row('2', '2026-03-03', -5)], '2026-03-04')
    expect(r.updates.map(u => u.id).sort()).toEqual(['1', '2'])
    expect(r.inserts).toHaveLength(1)
  })
  it('turns a pending charge into the posted one, with its final amount', () => {
    const r = reconcile([p('posted', '2026-03-05', 24, { pending_transaction_id: 'pend' })], [row('1', '2026-03-03', -20, { source: 'plaid', plaid_id: 'pend' })], null)
    expect(r.inserts).toEqual([])
    expect(r.updates).toEqual([{ id: '1', patch: { plaid_id: 'posted', amount: -24, pending: false, date: '2026-03-05' } }])
  })
  it('adds nothing the second time', () => {
    expect(reconcile([p('a', '2026-03-03', 5)], [row('1', '2026-03-03', -5, { plaid_id: 'a' })], '2026-03-04').inserts).toEqual([])
  })
  it('keeps the direction and amount apart', () => {
    expect(reconcile([p('a', '2026-03-03', -5)], [row('1', '2026-03-03', -5)], '2026-03-04').updates).toEqual([])
  })
  it('adds everything for an account with no file', () => {
    expect(reconcile([p('a', '2020-01-01', 5)], [], null).inserts).toHaveLength(1)
  })
})

describe('matchAccounts', () => {
  const acct = (account_id: string, mask: string | null, type: string, subtype: string, name = 'Account'): PlaidAccount => ({ account_id, mask, name, official_name: null, type, subtype, balances: { current: 1, available: null, limit: null } })
  const our = (id: string, institution: string, mask: string, kind: OurAccount['kind'], name = id, external_id: string | null = null): OurAccount => ({ id, institution, mask, kind, name, external_id })
  it('uses the last digits at the same bank only', () => {
    const m = matchAccounts([acct('p1', '1111', 'depository', 'checking')], 'Sample Bank of Ohio', [our('wrong', 'Other Bank', '1111', 'checking'), our('right', 'Sample Bank', '1111', 'checking')])
    expect(m.get('p1')?.id).toBe('right')
  })
  it('matches by type when there is no number, and never guesses between two', () => {
    expect(matchAccounts([acct('p', null, 'depository', 'paypal')], 'PayPal', [our('w', 'PayPal', '', 'checking')]).get('p')?.id).toBe('w')
    expect(matchAccounts([acct('p', '9', 'depository', 'savings')], 'Sample', [our('a', 'Sample', '', 'savings'), our('b', 'Sample', '', 'savings')]).get('p')).toBeNull()
  })
  it('tells a Roth IRA from another investment account', () => {
    const m = matchAccounts([acct('r', '22', 'investment', 'roth'), acct('i', '33', 'investment', 'brokerage')], 'Sample', [our('roth', 'Sample', '', 'investment', 'Roth IRA'), our('ind', 'Sample', '33', 'investment')])
    expect([m.get('r')?.id, m.get('i')?.id]).toEqual(['roth', 'ind'])
  })
  it('sticks with an account it already knows', () => {
    expect(matchAccounts([acct('p', '5555', 'credit', 'credit card')], 'Sample', [our('a', 'Sample', '5555', 'credit'), our('b', 'Sample', '1', 'credit', 'b', 'p')]).get('p')?.id).toBe('b')
  })
})

it('only trusts confident categories and leaves people alone', () => {
  const c = (primary: string, detailed = '', confidence_level = 'HIGH') => plaidCategory({ primary, detailed, confidence_level })
  expect([c('FOOD_AND_DRINK', 'FOOD_AND_DRINK_GROCERIES'), c('FOOD_AND_DRINK', 'X', 'LOW'), c('TRANSFER_OUT', 'TRANSFER_OUT_ACCOUNT_TRANSFER'), c('LOAN_PAYMENTS', 'LOAN_PAYMENTS_CREDIT_CARD_PAYMENT')]).toEqual(['Groceries', null, null, 'Credit Card Payment'])
  expect([plaidKind({ type: 'depository', subtype: 'cd' }), plaidKind({ type: 'depository', subtype: 'paypal' }), plaidKind({ type: 'credit', subtype: 'credit card' })]).toEqual(['cd', 'checking', 'credit'])
})
