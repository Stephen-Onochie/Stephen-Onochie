import { createClient } from '@supabase/supabase-js'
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

  // Every read must hit the database. Next caches a server component's GET
  // fetches even on a force-dynamic page, which froze this list at whatever it
  // held on the first visit after a deploy: new gifts and "I bought this"
  // never showed up.
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  })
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
