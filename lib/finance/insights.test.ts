import { describe, expect, it } from 'vitest'
import { findDoubles, type BankTx } from './doubles'
import { mergeBills } from './book'
import { addCadence, billName, cadenceFor, findRecurring, monthTotals, safeToSpend, shiftMonth, threeMonthAverage, type Kinds } from './insights'

const kinds: Kinds = new Map([['food', 'spend'], ['pay', 'income'], ['move', 'transfer'], ['inv', 'transfer']])
let n = 0
const tx = (date: string, amount: number, name = 'Noodle Bar', category_id: string | null = 'food', more: Partial<BankTx> = {}): BankTx =>
  ({ id: `t${n++}`, date, amount, name, raw_name: name.toUpperCase(), account_id: 'bank', category_id, ignored: false, pending: false, ...more })

describe('totals', () => {
  it('nets refunds, skips transfers and ignored, and counts unsorted by direction', () => {
    const m = monthTotals([
      tx('2026-03-01', -20), tx('2026-03-02', 5), tx('2026-03-03', -99, 'Card payment', 'move'), tx('2026-03-04', -7, 'X', 'food', { ignored: true }),
      tx('2026-03-05', -0.1, 'Y', null), tx('2026-03-05', -0.2, 'Y', null), tx('2026-03-06', 10, 'Z', null), tx('2026-03-07', 100, 'Job', 'pay'), tx('2026-04-01', -50),
    ], kinds, '2026-03')
    expect([m.spend, m.income, m.byCategory.get('food'), m.byCategory.get(''), m.byDay[4]]).toEqual([15.3, 110, 15, 0.3, 0.3])
  })
  it('averages only months the history covers', () => {
    expect(threeMonthAverage([tx('2026-02-01', -30), tx('2026-03-10', -10), tx('2026-03-20', -10)], kinds, '2026-04', 15)?.spend).toBe(20)
    expect(threeMonthAverage([tx('2026-04-02', -30)], kinds, '2026-04')).toBeNull()
  })
  it('steps across years and short months', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(addCadence('2026-01-31', cadenceFor(30))).toBe('2026-02-28')
  })
})

describe('recurring', () => {
  const monthly = (price: number[], name = 'Streamer') => price.map((p, i) => tx(`2026-0${i + 1}-10`, -p, name))
  it('finds a steady bill and its price increase', () => {
    const [b] = findRecurring(monthly([10, 10, 10, 12]), kinds, 'spend', '2026-04-20')
    expect(b).toMatchObject({ amount: 12, wasAmount: 10, next: '2026-05-10', yearly: 144 })
  })
  it('ignores a store with changing prices, and bills that stopped', () => {
    expect(findRecurring(monthly([10, 25, 41, 17]), kinds, 'spend', '2026-04-20')).toEqual([])
    expect(findRecurring(monthly([10, 10, 10, 10]), kinds, 'spend', '2026-07-20')).toEqual([])
  })
  it('separates subscriptions billed under one name', () => {
    const mixed = [...monthly([1, 1, 1, 1], 'App Store'), ...[1, 2, 3, 4].map(m => tx(`2026-0${m}-22`, -13, 'App Store'))]
    expect(findRecurring(mixed, kinds, 'spend', '2026-04-25').map(b => b.amount).sort((a, b) => a - b)).toEqual([1, 13])
  })
  it('finds paychecks of different sizes but not interest', () => {
    const pay = ['2026-03-01', '2026-03-15', '2026-03-29', '2026-04-12'].flatMap((d, i) => [tx(d, 200 + i * 60, 'Job', 'pay'), tx(d, 30, 'Interest earned', 'pay')])
    expect(findRecurring(pay, kinds, 'income', '2026-04-14').map(p => p.next)).toEqual(['2026-04-26'])
  })
  it('names bills plainly', () => {
    expect(['RECURRING PURCHASE AT CANVA, CAMDEN, DE ON 1', 'Payment to Sample Co Inc.', 'Spotify', 'MONTHLY SERVICE CHARGE', 'SAMPLE PAYROLL PAYROLL 6ABCD86EF8N 122126'].map(billName)).toEqual(['Canva', 'Sample Co', 'Spotify', 'Monthly Service Charge', 'Sample Payroll'])
  })
  it('keeps a decision about a found bill', () => {
    const found = findRecurring(monthly([10, 10, 10, 10]), kinds, 'spend', '2026-04-20')
    const saved = { id: '1', key: found[0].key, name: 'TV', kind: 'detected' as const, status: 'cancel' as const, amount: null, cadence_days: null, next_date: null, reviewed_on: '2026-04-19' }
    expect(mergeBills(found, [saved])[0]).toMatchObject({ name: 'TV', status: 'cancel', amount: 10 })
  })
})

describe('doubles', () => {
  const wallet = { account_id: 'pp' }
  const find = (list: BankTx[]) => findDoubles(list, kinds, new Set(['pp'])).map(d => [d.why, d.keep.account_id, d.extras.length])
  it('keeps the bank copy, or one wallet copy', () => {
    expect(find([tx('2026-03-01', -9, 'Payment to Sample', 'food', wallet), tx('2026-03-01', -9, 'Payment to Sample', 'food', wallet), tx('2026-03-03', -9, 'SAMPLE CO')])).toEqual([['both', 'bank', 2]])
    expect(find([tx('2026-03-01', -9, 'Sample', 'food', wallet), tx('2026-03-01', -9, 'Sample', 'food', wallet)])).toEqual([['twice', 'pp', 1]])
  })
  it('leaves real repeats, other stores and one-to-one matches alone', () => {
    expect(find([tx('2026-03-01', -9), tx('2026-03-01', -9)])).toEqual([])
    expect(find([tx('2026-03-01', -9, 'Sample', 'food', wallet), tx('2026-03-02', -9, 'Other Shop')])).toEqual([])
    expect(find([tx('2026-03-01', -9, 'Sample', 'food', wallet), tx('2026-03-02', -9, 'Sample', 'food', wallet), tx('2026-03-03', -9, 'Sample')])).toEqual([['both', 'bank', 1]])
  })
})

it('works out what is safe to spend', () => {
  const pay = ['2026-03-01', '2026-03-15', '2026-03-29', '2026-04-12'].map(d => tx(d, 1000, 'Job', 'pay'))
  const txs = [...pay, tx('2026-04-13', -100, 'Broker', 'inv')]
  const s = safeToSpend({
    cash: 2000, owedOnCards: 300, bills: [{ amount: 50, next: '2026-04-20' }, { amount: 70, next: '2026-04-26' }],
    paychecks: findRecurring(txs, kinds, 'income', '2026-04-14'), txs, kinds, investCategoryIds: new Set(['inv']), investPct: 30, cushion: 200, today: '2026-04-14',
  })
  expect(s).toMatchObject({ payday: '2026-04-26', days: 12, value: 2000 - 300 - 50 - 200 - 200 })
})
