import type { AccountKind, CategoryKind, ImportRow } from '@/types/finance'

/** RFC 4180 parsing: quoted fields may hold commas, quotes and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  const src = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"'
        i++
      } else if (c === '"') quoted = false
      else field += c
    } else if (c === '"' && field === '') quoted = true
    else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += c
  }
  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter(r => r.some(f => f.trim()))
}

export function parseDate(value: string): string | null {
  const v = value.trim()
  const iso = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  const us = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/)
  const parts = iso ? [iso[1], iso[2], iso[3]] : us ? [us[3].length === 2 ? `20${us[3]}` : us[3], us[1], us[2]] : null
  if (!parts) return null
  const [y, m, d] = parts
  const out = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  const check = new Date(`${out}T12:00:00Z`)
  return !Number.isNaN(check.getTime()) && check.toISOString().slice(0, 10) === out ? out : null
}

export function parseAmount(value: string): number | null {
  const v = value.trim()
  const negative = /^\(.*\)$/.test(v) || /^[$+\s]*[-−]/.test(v)
  const digits = v.replace(/[^0-9.]/g, '')
  if (!/^\d*\.?\d+$|^\d+\.$/.test(digits)) return null
  const cents = Math.round(Number(digits) * 100)
  return cents === 0 ? 0 : (negative ? -cents : cents) / 100
}

const COLUMNS = {
  date: ['date', 'transaction date', 'posted date', 'trans date'],
  originalDate: ['original date'],
  amount: ['amount'],
  name: ['name', 'merchant', 'payee', 'description'],
  custom: ['custom name'],
  description: ['description', 'original description', 'statement description', 'original statement'],
  category: ['category'],
  account: ['account name', 'account'],
  accountType: ['account type'],
  mask: ['account number'],
  institution: ['institution name', 'institution'],
  note: ['note', 'notes'],
  tags: ['transaction tags', 'tags'],
  ignored: ['ignored from'],
} as const

const INCOME = /^(income|paycheck|payroll|earnings|interest|salary)/i
const TRANSFER = /transfer|credit card payment|^investment|^savings/i

export function categoryKind(name: string): CategoryKind {
  if (INCOME.test(name)) return 'income'
  return TRANSFER.test(name) ? 'transfer' : 'spend'
}

export function accountKind(type: string, name: string): AccountKind {
  const s = `${type} ${name}`.toLowerCase()
  if (/certificate|\bcd\b/.test(s)) return 'cd'
  if (/credit card|\bcredit\b(?! union)/.test(s)) return 'credit'
  if (/invest|brokerage|\bira\b|401|utma|individual/.test(s)) return 'investment'
  if (/saving|hysa|emergency/.test(s)) return 'savings'
  if (/checking|venmo|paypal|cash app/.test(s)) return 'checking'
  if (/loan|mortgage/.test(s)) return 'loan'
  return 'other'
}

export interface ParsedImport {
  rows: ImportRow[]
  skipped: { line: number; reason: string }[]
  /** Whether the file writes money out as a positive number, as Rocket Money does. */
  outIsPositive: boolean
}

/** Turns an export into rows with money out negative. Throws when it isn't a transaction file. */
export function readTransactions(text: string, forceOutIsPositive?: boolean): ParsedImport {
  const [header, ...body] = parseCsv(text)
  const heads = (header ?? []).map(h => h.trim().toLowerCase())
  const col = Object.fromEntries(
    Object.entries(COLUMNS).map(([k, names]) => [k, names.map(n => heads.indexOf(n)).find(i => i >= 0) ?? -1])
  ) as Record<keyof typeof COLUMNS, number>
  const missing = (['date', 'amount', 'name'] as const).filter(k => col[k] < 0)
  if (missing.length) throw new Error(`This file has no ${missing.join(' or ')} column, so it isn't a transaction export.`)
  const get = (r: string[], k: keyof typeof COLUMNS) => (col[k] < 0 ? '' : (r[col[k]] ?? '').trim())

  const amounts = body.map(r => ({ amount: parseAmount(get(r, 'amount')) ?? 0, category: get(r, 'category') }))
  // Income rows show which way the file counts. Without any, most rows are spending.
  const income = amounts.filter(a => INCOME.test(a.category) && a.amount)
  const sample = income.length ? income.map(a => -a.amount) : amounts.map(a => a.amount)
  const guess = sample.filter(n => n > 0).length >= sample.filter(n => n < 0).length
  const outIsPositive = forceOutIsPositive ?? guess

  const rows: ImportRow[] = []
  const skipped: ParsedImport['skipped'] = []
  const seen = new Map<string, number>()
  body.forEach((r, i) => {
    const date = parseDate(get(r, 'date'))
    const amount = parseAmount(get(r, 'amount'))
    if (!date) return void skipped.push({ line: i + 2, reason: 'no date' })
    if (amount === null) return void skipped.push({ line: i + 2, reason: 'no amount' })
    const rawName = get(r, 'description') || get(r, 'name')
    // Built only from what the bank said, so edits made in Rocket Money don't
    // turn a later export into duplicates. The count keeps two real, identical
    // purchases on one day apart.
    const base = [parseDate(get(r, 'originalDate')) ?? date, amount.toFixed(2), rawName.toLowerCase().replace(/\s+/g, ' '), get(r, 'institution').toLowerCase(), get(r, 'mask').replace(/\D/g, '').slice(-4)].join('|')
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    rows.push({
      key: `csv|${base}|${n}`,
      date,
      amount: amount === 0 ? 0 : outIsPositive ? -amount : amount,
      rawName: rawName.slice(0, 300),
      name: (get(r, 'custom') || get(r, 'name') || rawName || 'Unnamed').slice(0, 200),
      category: /^uncategorized$/i.test(get(r, 'category')) ? '' : get(r, 'category').slice(0, 60),
      account: get(r, 'account').slice(0, 120) || 'Imported account',
      institution: get(r, 'institution').slice(0, 120),
      mask: get(r, 'mask').replace(/\D/g, '').slice(-4),
      accountType: get(r, 'accountType').slice(0, 60),
      note: get(r, 'note').slice(0, 1000),
      tags: get(r, 'tags').split(/[;,|]/).map(t => t.trim().slice(0, 40)).filter(Boolean).slice(0, 20),
      ignored: !/^(|no|false|none)$/i.test(get(r, 'ignored')),
    })
  })
  return { rows, skipped, outIsPositive }
}
