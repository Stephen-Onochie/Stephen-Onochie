import type { SupabaseClient } from '@supabase/supabase-js'
import { merchantKey } from './rules'
import { sortGroups, type SortGroup } from './sort'

const MAX_GROUPS = 40

/** Sorts one batch of uncategorized transactions, a store at a time. Unsure answers are saved as suggestions. */
export async function sortBatch(db: SupabaseClient, userId: string, sources = ['import', 'plaid', 'manual']) {
  const unsorted = () =>
  db.from('finance_transactions').select('id, name, raw_name, amount, date', { count: 'exact' })
    .eq('user_id', userId).in('source', sources).is('category_id', null).eq('needs_review', false).eq('ignored', false)

  const [todo, cats, past] = await Promise.all([
    unsorted().order('date', { ascending: false }).order('id').limit(500),
    db.from('finance_categories').select('id, name, kind').eq('user_id', userId).order('name'),
    db.from('finance_transactions').select('name, category_id').eq('user_id', userId).eq('sorted_by', 'you').not('category_id', 'is', null)
      .order('date', { ascending: false }).limit(300),
  ])
  for (const q of [todo, cats, past]) if (q.error) throw q.error
  if (!todo.data!.length) return { sorted: 0, review: 0, remaining: 0 }

  const groups = new Map<string, SortGroup & { ids: string[] }>()
  for (const t of todo.data!) {
    const direction = Number(t.amount) < 0 ? 'out' : 'in'
    const key = `${direction}|${merchantKey(t.name)}`
    const g: SortGroup & { ids: string[] } = groups.get(key) ?? { name: t.name, bankText: t.raw_name, direction, amounts: [], dates: [], ids: [] }
    g.ids.push(t.id)
    if (g.amounts.length < 5) {
      g.amounts.push(Math.abs(Number(t.amount)))
      g.dates.push(t.date)
    }
    groups.set(key, g)
  }
  const batch = [...groups.values()].slice(0, MAX_GROUPS)
  const catName = new Map(cats.data!.map(c => [c.id, c.name as string]))
  const catId = new Map(cats.data!.map(c => [c.name as string, c.id as string]))
  const examples = [...new Map(past.data!.map(p => [p.name as string, catName.get(p.category_id) ?? ''])).entries()]
    .slice(0, 80).map(([name, category]) => ({ name, category }))

  const answers = await sortGroups(
    batch.map(({ ids: _ids, ...g }) => g),
    cats.data!.map(c => ({ name: c.name, kind: c.kind })),
    examples
  )
  const writes = await Promise.all(batch.map((g, i) =>
    db.from('finance_transactions').update({
      name: answers[i].name,
      category_id: answers[i].category ? catId.get(answers[i].category!) : null,
      sorted_by: 'claude',
      needs_review: !answers[i].sure,
    }).eq('user_id', userId).in('id', g.ids)
  ))
  for (const w of writes) if (w.error) throw w.error

  const count = (sure: boolean) => batch.reduce((n, g, i) => n + (answers[i].sure === sure ? g.ids.length : 0), 0)
  return { sorted: count(true), review: count(false), remaining: (todo.count ?? 0) - count(true) - count(false) }
}
