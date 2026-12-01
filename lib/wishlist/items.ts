export type WishlistCategoryId = 'gymwear' | 'fragrances' | 'shoes'

export interface WishlistCategory {
  id: WishlistCategoryId
  label: string
  blurb: string
}

export interface WishlistItem {
  // Stable: claims are keyed on it. Never rename an id once the list is shared.
  id: string
  category: WishlistCategoryId
  name: string
  brand: string
  detail: string
  price: string
  url: string
}

export const WISHLIST_YEAR = 2026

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

// Sizes only render once filled in.
export const WISHLIST_SIZES: { label: string; value: string }[] = []

export const WISHLIST_ITEMS: WishlistItem[] = [
  {
    id: 'gymshark-crest-tee',
    category: 'gymwear',
    name: 'Crest T-Shirt',
    brand: 'Gymshark',
    detail: 'Regular fit, soft cotton. Any color.',
    price: '$22',
    url: 'https://www.gymshark.com/products/gymshark-crest-t-shirt-ss-tops-blue-ss26',
  },
  {
    id: 'gymshark-evolve-tee',
    category: 'gymwear',
    name: 'Evolve T-Shirt',
    brand: 'Gymshark',
    detail: 'Regular fit. Grey, White or Denim Grey.',
    price: '$38',
    url: 'https://www.gymshark.com/products/gymshark-evolve-t-shirt-ss-tops-grey-ss26',
  },
  {
    id: 'gymshark-off-duty-tee',
    category: 'gymwear',
    name: 'Off Duty T-Shirt',
    brand: 'Gymshark',
    detail: 'Regular fit, organic cotton. Smokey Grey or Black.',
    price: '$36',
    url: 'https://www.gymshark.com/products/gymshark-off-duty-t-shirt-ss-tops-grey-ss26',
  },
]

export function isWishlistItemId(id: unknown): id is string {
  return typeof id === 'string' && WISHLIST_ITEMS.some(item => item.id === id)
}
