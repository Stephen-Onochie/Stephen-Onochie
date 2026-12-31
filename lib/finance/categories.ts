import type { CategoryKind } from '@/types/finance'

export const DEFAULT_CATEGORIES: { name: string; kind: CategoryKind; color: string }[] = [
  { name: 'Dining & Drinks', kind: 'spend', color: '#A63D1E' },
  { name: 'Groceries', kind: 'spend', color: '#5F7A3A' },
  { name: 'Shopping', kind: 'spend', color: '#C9A84C' },
  { name: 'Clothing', kind: 'spend', color: '#7A4E8A' },
  { name: 'Entertainment & Rec.', kind: 'spend', color: '#C26A3D' },
  { name: 'Software & Tech', kind: 'spend', color: '#3E6C8F' },
  { name: 'Auto & Transport', kind: 'spend', color: '#4F5D6B' },
  { name: 'Bills & Utilities', kind: 'spend', color: '#6B4F2A' },
  { name: 'Education', kind: 'spend', color: '#2F7F79' },
  { name: 'Personal Care', kind: 'spend', color: '#B3657A' },
  { name: 'Medical', kind: 'spend', color: '#8F2F3F' },
  { name: 'Travel & Vacation', kind: 'spend', color: '#3B8AA8' },
  { name: 'Fees', kind: 'spend', color: '#8A4B1F' },
  { name: 'Charitable Donations', kind: 'spend', color: '#9A7B2E' },
  { name: 'Income', kind: 'income', color: '#3F7D4E' },
  { name: 'Internal Transfers', kind: 'transfer', color: '#8C7355' },
  { name: 'Credit Card Payment', kind: 'transfer', color: '#6E5B3C' },
  { name: 'Investment', kind: 'transfer', color: '#50692F' },
]

const SPARE = ['#A8743A', '#5B6FA0', '#7D8B3C', '#9C5A8C', '#3F7F6B', '#B0503F']
export const colorFor = (name: string) =>
  DEFAULT_CATEGORIES.find(c => c.name === name)?.color ?? SPARE[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % SPARE.length]
