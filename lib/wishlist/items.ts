import type { WishlistCategory, WishlistCategoryId, WishlistItemDraft, WishlistSize } from '@/types/wishlist'

export const WISHLIST_YEAR = 2026
export const WISHLIST_PATH = '/wishlist'
export const WISHLIST_GOAL = 10
export const MAX_SIZES = 8

export const WISHLIST_CATEGORIES: WishlistCategory[] = [
  {
    id: 'gymwear',
    label: 'Gymwear',
    blurb: 'Regular or relaxed fit tees, no slim or body fit.',
  },
  {
    id: 'fragrances',
    label: 'Fragrances',
    blurb: 'A new cologne for everyday wear.',
  },
  {
    id: 'shoes',
    label: 'Shoes',
    blurb: 'Sneakers for class and the gym.',
  },
]

export function isWishlistCategory(id: unknown): id is WishlistCategoryId {
  return WISHLIST_CATEGORIES.some(c => c.id === id)
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Family taps these links, so only real web addresses get through. A bare
// "gymshark.com/..." is treated as https.
export function normalizeUrl(input: string): string | null {
  const raw = input.trim()
  if (!raw) return null
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`
  try {
    const url = new URL(candidate)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    if (!url.hostname.includes('.')) return null
    return url.toString()
  } catch {
    return null
  }
}

// Photos are hot-linked from the store, so they must be https to load on the
// family page.
export function normalizeImageUrl(input: string): string | null {
  const url = normalizeUrl(input.trim().replace(/^http:\/\//i, 'https://'))
  return url && url.startsWith('https://') && url.length <= 2000 ? url : null
}

export function validateDraft(draft: WishlistItemDraft): string | null {
  if (!draft.name.trim()) return 'Give the gift a name.'
  if (draft.name.trim().length > 120) return 'Keep the name under 120 characters.'
  if (draft.detail.trim().length > 300) return 'Keep the note under 300 characters.'
  if (draft.url.trim() && !normalizeUrl(draft.url)) return 'That link doesn’t look like a web address.'
  if (draft.imageUrl.trim() && !normalizeImageUrl(draft.imageUrl)) return 'That photo link doesn’t look like a web address.'
  return null
}

export function cleanSizes(sizes: WishlistSize[]): WishlistSize[] {
  return sizes
    .map(s => ({ label: s.label.trim().slice(0, 40), value: s.value.trim().slice(0, 40) }))
    .filter(s => s.label && s.value)
    .slice(0, MAX_SIZES)
}
