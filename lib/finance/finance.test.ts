import { describe, expect, it } from 'vitest'
import { accountKind, categoryKind, parseAmount, parseCsv, parseDate, readTransactions } from './csv'
import { findRule, merchantKey } from './rules'

const HEAD = 'Date,Original Date,Account Type,Account Name,Account Number,Institution Name,Name,Custom Name,Amount,Description,Category,Note,Ignored From,Tax Deductible,Transaction Tags'
const file = (...rows: string[]) => [HEAD, ...rows].join('\r\n')
const LUNCH = '2026-11-02,2026-11-01,Credit Card,Card,x1111,Sample Bank,Noodle Bar,,12.50,NOODLE BAR 0042,Dining & Drinks,,,,'
const PAY = '2026-11-03,2026-11-03,Cash,Checking,x2222,Sample Bank,Payroll,,-500.00,PAYROLL,Income,,,,'

describe('csv', () => {
  it('keeps commas, quotes and line breaks inside quotes', () => {
    expect(parseCsv('\uFEFFa,b\n"x, ""y""\nz",2\n')).toEqual([['a', 'b'], ['x, "y"\nz', '2']])
  })
  it('reads dates and rejects impossible ones', () => {
    expect(parseDate('1/5/26')).toBe('2026-01-05')
    expect(parseDate('2026-02-30')).toBeNull()
    expect(parseDate('soon')).toBeNull()
  })
  it('reads amounts to the cent', () => {
    expect(['$1,234.56', '-5', '($7.10)', '-$0.01', '1.005'].map(parseAmount)).toEqual([1234.56, -5, -7.1, -0.01, 1])
    expect(parseAmount('n/a')).toBeNull()
    expect(parseAmount('')).toBeNull()
  })
  it('stores money out as negative, whichever way the file counts', () => {
    const rm = readTransactions(file(LUNCH, PAY))
    expect(rm.outIsPositive).toBe(true)
    expect(rm.rows.map(r => r.amount)).toEqual([-12.5, 500])
    const flipped = readTransactions(file(LUNCH.replace('12.50', '-12.50'), PAY.replace('-500', '500')))
    expect(flipped.rows.map(r => r.amount)).toEqual([-12.5, 500])
  })
  it('gives twin purchases their own keys and the same keys on re-import', () => {
    const a = readTransactions(file(LUNCH, LUNCH, PAY)).rows.map(r => r.key)
    expect(new Set(a).size).toBe(3)
    const edited = LUNCH.replace('Noodle Bar,,', 'Noodle Bar,Lunch,').replace('Dining & Drinks', 'Groceries').replace('2026-11-02', '2026-11-05')
    expect(readTransactions(file(edited, LUNCH, PAY)).rows.map(r => r.key)).toEqual(a)
  })
  it('reports rows it cannot read and refuses other files', () => {
    expect(readTransactions(file(LUNCH, LUNCH.replace('12.50', 'x'))).skipped).toEqual([{ line: 3, reason: 'no amount' }])
    expect(() => readTransactions('a,b\n1,2')).toThrow(/no date or amount or name/)
  })
  it('reads ignored, uncategorized and custom names', () => {
    const [r] = readTransactions(file(LUNCH.replace('Noodle Bar,,', 'Noodle Bar,Lunch,').replace('Dining & Drinks,,,,', 'Uncategorized,hi,everything,,trip;food'))).rows
    expect(r).toMatchObject({ name: 'Lunch', rawName: 'NOODLE BAR 0042', category: '', note: 'hi', ignored: true, tags: ['trip', 'food'], mask: '1111' })
  })
  it('tells transfers and income from spending', () => {
    expect(['Credit Card Payment', 'Internal Transfers', 'Income', 'Loan Payment', 'Shopping'].map(categoryKind)).toEqual(['transfer', 'transfer', 'income', 'spend', 'spend'])
  })
  it('sorts accounts', () => {
    expect([['Cash', '13 MONTH CERTIFICATE'], ['Credit Card', 'X'], ['', 'Credit Union Savings'], ['Investment', 'ROTH IRA'], ['', 'Venmo']].map(([t, n]) => accountKind(t, n)))
      .toEqual(['cd', 'credit', 'savings', 'investment', 'checking'])
  })
})

describe('rules', () => {
  const rule = (match: string) => ({ match, rename: null, category_id: match })
  it('prefers the longest match', () => {
    expect(findRule([rule('uber'), rule('Uber  Eats')], 'x', 'UBER EATS 123')?.match).toBe('Uber  Eats')
    expect(findRule([rule('uber')], 'Lyft', 'LYFT')).toBeNull()
  })
  it('groups one store across receipts', () => {
    expect(merchantKey('NOODLE BAR #0042')).toBe(merchantKey('Noodle Bar 917'))
    expect(merchantKey('7-11')).toBe('7-11')
  })
})
