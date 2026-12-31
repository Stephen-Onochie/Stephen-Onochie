export type AccountKind = 'checking' | 'savings' | 'cd' | 'credit' | 'investment' | 'cash' | 'property' | 'loan' | 'other'
export type CategoryKind = 'spend' | 'income' | 'transfer'

export interface FinanceAccount {
  id: string
  name: string
  institution: string
  mask: string
  kind: AccountKind
}

export interface FinanceCategory {
  id: string
  name: string
  kind: CategoryKind
  color: string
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
