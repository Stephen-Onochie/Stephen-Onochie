import { NextResponse } from 'next/server'
import { z } from 'zod/v4'
import { NO_STORE, errorJson, ownerSession } from '@/lib/auth/owner'
import { DEFAULT_CATEGORIES, colorFor } from '@/lib/finance/categories'
import { accountKind, categoryKind } from '@/lib/finance/csv'
import { findRule, type Rule } from '@/lib/finance/rules'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const bodySchema = z.object({
  rows: z.array(z.object({
    key: z.string().min(5).max(600),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    amount: z.number().min(-1e9).max(1e9),
    rawName: z.string().max(300),
    name: z.string().min(1).max(200),
    category: z.string().max(60),
    account: z.string().min(1).max(120),
    institution: z.string().max(120),
    mask: z.string().max(4),
    accountType: z.string().max(60),
    note: z.string().max(1000),
    tags: z.array(z.string().max(40)).max(20),
    ignored: z.boolean(),
  })).min(1).max(500),
})

// Adds one batch of a transaction export. Rows already here are left alone, so
// importing the same file twice changes nothing.
export async function POST(request: Request) {
  const auth = await ownerSession()
  if (!auth.ok) return auth.response
  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Those rows could not be read' }, { status: 400 })
  const { rows } = parsed.data
  const db = auth.supabase
  const user_id = auth.user.id

  try {
    const names = new Set(rows.map(r => r.category).filter(Boolean))
    const categories = [
      ...DEFAULT_CATEGORIES,
      ...[...names].filter(n => !DEFAULT_CATEGORIES.some(d => d.name === n)).map(name => ({ name, kind: categoryKind(name), color: colorFor(name) })),
    ]
    const accountKey = (r: (typeof rows)[number]) => [r.institution, r.account, r.mask].join('|').toLowerCase()
    const accounts = [...new Map(rows.map(r => [accountKey(r), r])).entries()].map(([key, r]) => ({
      user_id, key, name: r.account, institution: r.institution, mask: r.mask, kind: accountKind(r.accountType, r.account),
    }))

    const seeded = await Promise.all([
      db.from('finance_categories').upsert(categories.map(c => ({ ...c, user_id })), { onConflict: 'user_id,name', ignoreDuplicates: true }),
      db.from('finance_accounts').upsert(accounts, { onConflict: 'user_id,key', ignoreDuplicates: true }),
    ])
    for (const s of seeded) if (s.error) throw s.error
    const [cats, accts, rules] = await Promise.all([
      db.from('finance_categories').select('id, name'),
      db.from('finance_accounts').select('id, key, external_id, import_through'),
      db.from('finance_rules').select('match, rename, category_id'),
    ])
    for (const q of [cats, accts, rules]) if (q.error) throw q.error
    const catId = new Map(cats.data!.map(c => [c.name as string, c.id as string]))
    const acctId = new Map(accts.data!.map(a => [a.key as string, a.id as string]))
    // A connected bank supplies everything after the first file; older rows still come from files.
    const live = new Map(accts.data!.filter(a => a.external_id).map(a => [a.key as string, (a.import_through as string | null) ?? '']))
    const wanted = rows.filter(r => !live.has(accountKey(r)) || r.date <= live.get(accountKey(r))!)
    if (!wanted.length) return NextResponse.json({ added: 0, already: rows.length }, { headers: NO_STORE })

    const { data: added, error } = await db
      .from('finance_transactions')
      .upsert(
        wanted.map(r => {
          const rule = findRule(rules.data as Rule[], r.name, r.rawName)
          const imported = catId.get(r.category) ?? null
          return {
            user_id,
            account_id: acctId.get(accountKey(r)) ?? null,
            date: r.date,
            amount: r.amount,
            raw_name: r.rawName,
            name: rule?.rename || r.name,
            category_id: rule?.category_id ?? imported,
            sorted_by: rule?.category_id ? 'rule' : imported ? 'import' : null,
            note: r.note,
            tags: r.tags,
            ignored: r.ignored,
            import_key: r.key,
          }
        }),
        { onConflict: 'user_id,import_key', ignoreDuplicates: true }
      )
      .select('id')
    if (error) throw error
    return NextResponse.json({ added: added.length, already: rows.length - added.length }, { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
