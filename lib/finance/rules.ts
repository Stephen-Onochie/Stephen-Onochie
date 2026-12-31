export interface Rule {
  match: string
  rename: string | null
  category_id: string | null
}

const clean = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()

/** The longest matching rule wins, so "uber eats" beats "uber". */
export function findRule<T extends Rule>(rules: T[], name: string, rawName: string): T | null {
  const text = `${clean(name)}\n${clean(rawName)}`
  return rules.reduce<T | null>((best, r) => {
    const m = clean(r.match)
    return m && text.includes(m) && (!best || m.length > clean(best.match).length) ? r : best
  }, null)
}

/** Groups the same store's charges: store numbers, dates and ids don't matter. */
export function merchantKey(name: string): string {
  const s = clean(name).replace(/[#*]?\w*\d[\w-]*/g, ' ').replace(/[^a-z&' ]/g, ' ').replace(/\s+/g, ' ').trim()
  return s.length >= 3 ? s : clean(name)
}
