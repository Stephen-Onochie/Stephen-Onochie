export type WishlistCategoryId = 'gymwear' | 'fragrances' | 'shoes'

export interface WishlistCategory {
  id: WishlistCategoryId
  label: string
  blurb: string
}

export interface WishlistSize {
  label: string
  value: string
}

export interface WishlistItemRow {
  id: string
  user_id: string
  category: string
  name: string
  brand: string
  detail: string
  price: string
  url: string | null
  image_url: string | null
  sort: number
  created_at: string
  updated_at: string
}

// What the public page gets: no owner id, no timestamps.
export interface WishlistItem {
  id: string
  category: string
  name: string
  brand: string
  detail: string
  price: string
  url: string | null
  image_url: string | null
}

export interface WishlistItemDraft {
  category: WishlistCategoryId
  name: string
  brand: string
  detail: string
  price: string
  url: string
  imageUrl: string
}
