export type AccountKind = 'checking' | 'savings' | 'cd' | 'credit' | 'investment' | 'cash' | 'property' | 'loan' | 'other'
export type CategoryKind = 'spend' | 'income' | 'transfer'

export interface FinanceAccount {
  id: string
  name: string
  institution: string
  mask: string
  kind: AccountKind
  balance: number | null
  balance_at: string | null
  included: boolean
  business: boolean
  usable_from: string | null
  connection_id: string | null
  credit_limit: number | null
  statement_balance: number | null
  min_payment: number | null
  payment_due: string | null
}

export interface FinanceCategory {
  id: string
  name: string
  kind: CategoryKind
  color: string
  monthly_cap: number | null
}

export interface FinanceBill {
  id: string
  key: string
  name: string
  kind: 'detected' | 'manual' | 'trial'
  status: 'active' | 'keep' | 'cancel' | 'dismissed'
  amount: number | null
  cadence_days: number | null
  next_date: string | null
  reviewed_on: string | null
}

export interface FinanceConnection {
  id: string
  institution: string
  kind: 'bank' | 'investment'
  status: 'ok' | 'reconnect' | 'error' | 'removed'
  error: string | null
  last_synced: string | null
}

export interface FinanceSettings {
  invest_pct: number
  cushion: number
}

export interface FinanceTransaction {
  id: string
  account_id: string | null
  date: string
  /** Dollars. Negative is money out. */
  amount: number
  raw_name: string
  name: string
  category_id: string | null
  sorted_by: 'import' | 'rule' | 'claude' | 'you' | null
  needs_review: boolean
  note: string
  tags: string[]
  ignored: boolean
  pending: boolean
}

/** One cleaned CSV row on its way to the server. */
export interface ImportRow {
  key: string
  date: string
  amount: number
  rawName: string
  name: string
  category: string
  account: string
  institution: string
  mask: string
  accountType: string
  note: string
  tags: string[]
  ignored: boolean
}
