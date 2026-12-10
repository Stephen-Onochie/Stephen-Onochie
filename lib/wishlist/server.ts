import { createAdminClient } from '@/lib/supabase/admin'
import type { WishlistItem, WishlistSize } from '@/types/wishlist'
import { cleanSizes } from './items'

export interface PublicWishlist {
  items: WishlistItem[]
  sizes: WishlistSize[]
  claimed: string[]
}

const EMPTY: PublicWishlist = { items: [], sizes: [], claimed: [] }

// The owner is HEALTH_USER_ID, same as the other public routes.
export async function getPublicWishlist(): Promise<PublicWishlist> {
  const ownerId = process.env.HEALTH_USER_ID
  if (!ownerId || !process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) return EMPTY

  const db = createAdminClient()
  const [items, settings, claims] = await Promise.all([
    db
      .from('wishlist_items')
      .select('id, category, name, brand, detail, price, url, image_url')
      .eq('user_id', ownerId)
      .order('sort', { ascending: true })
      .order('created_at', { ascending: true }),
    db.from('wishlist_settings').select('sizes').eq('user_id', ownerId).maybeSingle(),
    db.from('wishlist_claims').select('item_id'),
  ])

  const rawSizes = settings.data?.sizes
  return {
    items: (items.data ?? []) as WishlistItem[],
    sizes: Array.isArray(rawSizes) ? cleanSizes(rawSizes as WishlistSize[]) : [],
    claimed: (claims.data ?? []).map(row => row.item_id as string),
  }
}
