import { countsAs, daysBetween, type Kinds, type Tx } from './insights'
import { merchantKey } from './rules'

export type BankTx = Tx & { raw_name: string }
export interface Double {
  /** The row that should keep counting. */
  keep: BankTx
  /** Copies to leave out of totals. */
  extras: BankTx[]
  why: 'twice' | 'both'
}

const WALLET = /paypal|venmo|cash app/i
export const isWallet = (a: { name: string; institution: string }) => WALLET.test(`${a.name} ${a.institution}`)

/**
 * Finds purchases counted more than once because a wallet such as PayPal lists
 * the purchase (sometimes twice) and the bank lists the money leaving to pay
 * for it. Only looks at wallets: two equal charges at a bank can both be real.
 */
export function findDoubles(txs: BankTx[], kinds: Kinds, wallets: Set<string>): Double[] {
  const spend = txs.filter(t => t.amount < 0 && !t.pending && countsAs(t, kinds) === 'spend')
  const wallet = spend.filter(t => t.account_id && wallets.has(t.account_id))
  const bank = spend.filter(t => !t.account_id || !wallets.has(t.account_id))
  const used = new Set<string>()
  const groups = new Map<string, BankTx[]>()
  for (const t of wallet) {
    const k = [t.account_id, t.date, t.amount, merchantKey(t.name)].join('|')
    groups.set(k, [...(groups.get(k) ?? []), t])
  }
  const out: Double[] = []
  for (const list of groups.values()) {
    const first = list[0]
    const words = merchantKey(first.name).split(' ').filter(w => w.length > 3)
    const paid = bank.find(b => {
      const text = `${b.name} ${b.raw_name}`.toLowerCase()
      const gap = daysBetween(first.date, b.date)
      return !used.has(b.id) && b.amount === first.amount && gap >= -1 && gap <= 6 && (/paypal|venmo/.test(text) || words.some(w => text.includes(w)))
    })
    if (paid) {
      used.add(paid.id)
      out.push({ keep: paid, extras: list, why: 'both' })
    } else if (list.length > 1) out.push({ keep: first, extras: list.slice(1), why: 'twice' })
  }
  return out.sort((a, b) => b.keep.date.localeCompare(a.keep.date))
}
