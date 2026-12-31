import type { AccountKind } from '@/types/finance'

const BASE = 'https://production.plaid.com'

export class PlaidError extends Error {
  constructor(public code: string, message: string, public status = 502) {
    super(message)
  }
}

export const plaidReady = () => !!process.env.PLAID_CLIENT_ID && !!process.env.PLAID_SECRET

/** One call to Plaid. PLAID_BASE_URL exists only for local tests. */
export async function plaid<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  if (!plaidReady()) throw new PlaidError('NOT_CONFIGURED', 'PLAID_CLIENT_ID and PLAID_SECRET aren’t set in Vercel yet.', 503)
  const base = process.env.NODE_ENV === 'production' && process.env.VERCEL ? BASE : process.env.PLAID_BASE_URL ?? BASE
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'PLAID-CLIENT-ID': process.env.PLAID_CLIENT_ID!, 'PLAID-SECRET': process.env.PLAID_SECRET!, 'Plaid-Version': '2020-09-14' },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(45_000),
  })
  const json = await res.json().catch(() => null)
  if (!res.ok || !json) throw new PlaidError(json?.error_code ?? 'UNKNOWN', json?.error_message ?? `Plaid answered with error ${res.status}`)
  return json as T
}

export interface PlaidAccount {
  account_id: string
  mask: string | null
  name: string
  official_name: string | null
  type: string
  subtype: string | null
  balances: { current: number | null; available: number | null; limit: number | null }
}

export interface PlaidTransaction {
  transaction_id: string
  pending_transaction_id: string | null
  account_id: string
  amount: number
  date: string
  authorized_date: string | null
  name: string
  merchant_name: string | null
  original_description?: string | null
  pending: boolean
  personal_finance_category: { primary: string; detailed: string; confidence_level: string } | null
}

export function plaidKind(a: Pick<PlaidAccount, 'type' | 'subtype'>): AccountKind {
  const s = a.subtype ?? ''
  if (a.type === 'credit') return 'credit'
  if (a.type === 'loan') return 'loan'
  if (a.type === 'investment' || a.type === 'brokerage') return 'investment'
  if (a.type === 'depository') return s === 'cd' ? 'cd' : s === 'savings' || s === 'money market' || s === 'hsa' ? 'savings' : 'checking'
  return 'other'
}

/** Plaid's category as one of his, only when Plaid is confident. Money sent to people is left for Claude or him. */
export function plaidCategory(c: PlaidTransaction['personal_finance_category']): string | null {
  if (!c || !/^(VERY_)?HIGH$/.test(c.confidence_level)) return null
  const d = c.detailed
  switch (c.primary) {
    case 'INCOME': return 'Income'
    case 'BANK_FEES': return 'Fees'
    case 'ENTERTAINMENT': return 'Entertainment & Rec.'
    case 'FOOD_AND_DRINK': return /GROCERIES/.test(d) ? 'Groceries' : 'Dining & Drinks'
    case 'GENERAL_MERCHANDISE': return /CLOTHING/.test(d) ? 'Clothing' : 'Shopping'
    case 'MEDICAL': return 'Medical'
    case 'PERSONAL_CARE': return 'Personal Care'
    case 'TRANSPORTATION': return 'Auto & Transport'
    case 'TRAVEL': return 'Travel & Vacation'
    case 'RENT_AND_UTILITIES': return 'Bills & Utilities'
    case 'LOAN_PAYMENTS': return /CREDIT_CARD/.test(d) ? 'Credit Card Payment' : null
    case 'TRANSFER_IN':
    case 'TRANSFER_OUT': return /INVESTMENT/.test(d) ? 'Investment' : null
    case 'GENERAL_SERVICES': return /EDUCATION/.test(d) ? 'Education' : /AUTOMOTIVE/.test(d) ? 'Auto & Transport' : null
    case 'GOVERNMENT_AND_NON_PROFIT': return /DONATIONS/.test(d) ? 'Charitable Donations' : null
    default: return null
  }
}
