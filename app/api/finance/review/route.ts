import { NextResponse } from 'next/server'
import { z } from 'zod/v4'
import { NO_STORE, errorJson, ownerSession } from '@/lib/auth/owner'
import { merchantKey } from '@/lib/finance/rules'

export const dynamic = 'force-dynamic'

const bodySchema = z.object({
  id: z.uuid(),
  category_id: z.uuid().nullable(),
  name: z.string().trim().min(1).max(200),
  note: z.string().max(1000),
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
  ignored: z.boolean(),
  /** Do the same for this store from now on, and for its past transactions. */
  always: z.boolean(),
})

export async function POST(request: Request) {
  const auth = await ownerSession()
  if (!auth.ok) return auth.response
  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'That edit could not be read' }, { status: 400 })
  const { id, always, ...edit } = parsed.data
  const db = auth.supabase

  try {
    const { data: before, error: readError } = await db.from('finance_transactions').select('name, raw_name').eq('id', id).single()
    if (readError) throw readError
    const { error } = await db.from('finance_transactions').update({ ...edit, sorted_by: 'you', needs_review: false }).eq('id', id)
    if (error) throw error

    let also = 0
    if (always && edit.category_id) {
      // The bank's wording stays the same on the next charge; a name Claude or
      // Stephen cleaned up doesn't, so match on whichever the bank text holds.
      const bank = before.raw_name.toLowerCase().replace(/\s+/g, ' ').trim()
      const candidates = [before.name.toLowerCase().trim(), merchantKey(before.raw_name), merchantKey(before.name)]
      const match = (candidates.find(c => c.length >= 3 && bank.includes(c)) ?? before.name.toLowerCase().trim()).slice(0, 200)
      if (match.length >= 2) {
        const { error: ruleError } = await db.from('finance_rules').upsert(
          { user_id: auth.user.id, match, rename: edit.name, category_id: edit.category_id },
          { onConflict: 'user_id,match' }
        )
        if (ruleError) throw ruleError
        const like = `%${match.replace(/[\\%_]/g, '\\$&')}%`
        const patch = { name: edit.name, category_id: edit.category_id, sorted_by: 'rule', needs_review: false }
        for (const column of ['raw_name', 'name']) {
          const { data, error: applyError } = await db.from('finance_transactions').update(patch)
            .ilike(column, like).neq('id', id).or('sorted_by.is.null,sorted_by.in.(import,claude)').select('id')
          if (applyError) throw applyError
          also += data.length
        }
      }
    }
    return NextResponse.json({ also }, { headers: NO_STORE })
  } catch (e) {
    return errorJson(e)
  }
}
