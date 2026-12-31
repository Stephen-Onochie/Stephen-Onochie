import type { Book } from './book'
import { countsAs, monthOf, shiftMonth, threeMonthAverage, monthTotals } from './insights'
import { merchantKey } from './rules'

const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

/** How to stop paying a kind of fee. */
export function feeTip(name: string): string | null {
  if (/service charge|maintenance|monthly fee/i.test(name)) return 'Ask the bank what waives it. Many have a student account, a minimum balance or a direct deposit rule.'
  if (/international|foreign|currency/i.test(name)) return 'Use a card with no foreign transaction fee for trips and overseas websites.'
  if (/atm/i.test(name)) return 'Use an in-network ATM, or get cash back at a store.'
  if (/overdraft|insufficient|returned/i.test(name)) return 'Turn on low-balance alerts, and ask the bank to refund it if it’s your first.'
  if (/late|interest charge/i.test(name)) return 'Turn on autopay for the full statement balance.'
  return null
}

/** One true thing worth knowing today, rotating by date. Every number is calculated here. */
export function dailyInsight(book: Book, today: string): { title: string; body: string } | null {
  const month = monthOf(today)
  const day = Number(today.slice(8))
  const now = monthTotals(book.txs, book.kinds, month, day)
  const avg = threeMonthAverage(book.txs, book.kinds, month, day)
  const name = (id: string) => book.categories.find(c => c.id === id)?.name
  const out: { title: string; body: string }[] = []

  const jumps = avg ? [...now.byCategory].filter(([id, v]) => id && v - (avg.byCategory.get(id) ?? 0) > 40).sort((a, b) => b[1] - (avg.byCategory.get(b[0]) ?? 0) - (a[1] - (avg.byCategory.get(a[0]) ?? 0))) : []
  if (jumps[0]) out.push({ title: `${name(jumps[0][0])} is running hot`, body: `You’re at ${usd(jumps[0][1])} so far. You usually spend ${usd(avg!.byCategory.get(jumps[0][0]) ?? 0)} by this point in the month.` })

  const live = book.bills.filter(b => b.status !== 'dismissed' && b.cadence)
  const yearly = live.reduce((n, b) => n + b.yearly, 0)
  if (live.length > 2) out.push({ title: `Your ${live.length} recurring charges cost ${usd(yearly)} a year`, body: `The biggest is ${[...live].sort((a, b) => b.yearly - a.yearly)[0].name}. Cut one you don’t use and send it to a goal.` })

  const from = shiftMonth(month, -2)
  const visits = new Map<string, { name: string; n: number; total: number }>()
  for (const t of book.txs) {
    if (monthOf(t.date) < from || t.amount >= 0 || countsAs(t, book.kinds) !== 'spend' || !t.category_id || !/dining/i.test(name(t.category_id) ?? '')) continue
    const k = merchantKey(t.name)
    const v = visits.get(k) ?? { name: t.name, n: 0, total: 0 }
    visits.set(k, { name: v.name, n: v.n + 1, total: v.total - t.amount })
  }
  const top = [...visits.values()].sort((a, b) => b.n - a.n)[0]
  if (top && top.n >= 4) out.push({ title: `${top.n} trips to ${top.name}`, body: `That’s ${usd(top.total)} since the start of ${new Date(`${from}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' })}. Skip one a week and you’d barely notice.` })

  const fees = book.txs.filter(t => t.date.slice(0, 4) === today.slice(0, 4) && t.amount < 0 && countsAs(t, book.kinds) === 'spend' && (/^fees$/i.test(name(t.category_id ?? '') ?? '') || /service charge/i.test(t.name)))
  const feeTotal = fees.reduce((n, t) => n - t.amount, 0)
  if (feeTotal > 10) {
    const byName = new Map<string, { name: string; total: number }>()
    for (const t of fees) byName.set(merchantKey(t.name), { name: t.name, total: (byName.get(merchantKey(t.name))?.total ?? 0) - t.amount })
    const worst = [...byName.values()].sort((a, b) => b.total - a.total)[0]
    out.push({ title: `Fees took ${usd(feeTotal)} this year`, body: feeTip(worst.name) ?? 'Check the Spending tab to see which ones, then ask for a refund.' })
  }
  if (now.income > 0 && now.spend > now.income) out.push({ title: `You’ve spent ${usd(now.spend - now.income)} more than came in`, body: 'One big month happens. Check what drove it before next month starts.' })
  else if (now.income > now.spend && now.spend > 0) out.push({ title: `You’ve kept ${Math.round((1 - now.spend / now.income) * 100)}% of this month’s income`, body: 'Send some to a goal today, before it finds something else to do.' })
  return out.length ? out[Math.floor(Date.parse(`${today}T12:00:00Z`) / 86_400_000) % out.length] : null
}
