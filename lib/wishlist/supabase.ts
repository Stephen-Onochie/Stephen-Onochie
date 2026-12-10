import type { SupabaseClient } from '@supabase/supabase-js'
import type { WishlistItemDraft, WishlistItemRow, WishlistSize } from '@/types/wishlist'
import { cleanSizes, normalizeImageUrl, normalizeUrl } from './items'

function toColumns(draft: WishlistItemDraft) {
  return {
    category: draft.category,
    name: draft.name.trim(),
    brand: draft.brand.trim(),
    detail: draft.detail.trim(),
    price: draft.price.trim(),
    url: normalizeUrl(draft.url),
    image_url: normalizeImageUrl(draft.imageUrl),
  }
}

export async function loadWishlist(supabase: SupabaseClient) {
  const [items, settings] = await Promise.all([
    supabase.from('wishlist_items').select('*').order('sort').order('created_at'),
    supabase.from('wishlist_settings').select('sizes').maybeSingle(),
  ])
  const error = items.error ?? settings.error
  if (error) throw new Error(error.message)
  const rawSizes = settings.data?.sizes
  return {
    items: (items.data ?? []) as WishlistItemRow[],
    sizes: Array.isArray(rawSizes) ? (rawSizes as WishlistSize[]) : [],
  }
}

export async function addItem(supabase: SupabaseClient, userId: string, draft: WishlistItemDraft, sort: number) {
  const { data, error } = await supabase
    .from('wishlist_items')
    .insert({ user_id: userId, sort, ...toColumns(draft) })
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return data as WishlistItemRow
}

export async function updateItem(supabase: SupabaseClient, id: string, draft: WishlistItemDraft, sort?: number) {
  const patch = { ...toColumns(draft), updated_at: new Date().toISOString(), ...(sort === undefined ? {} : { sort }) }
  const { data, error } = await supabase.from('wishlist_items').update(patch).eq('id', id).select('*').single()
  if (error) throw new Error(error.message)
  return data as WishlistItemRow
}

export async function deleteItem(supabase: SupabaseClient, id: string) {
  const { error } = await supabase.from('wishlist_items').delete().eq('id', id)
  if (error) throw new Error(error.message)
}

export async function saveOrder(supabase: SupabaseClient, order: { id: string; sort: number }[]) {
  const results = await Promise.all(
    order.map(o => supabase.from('wishlist_items').update({ sort: o.sort }).eq('id', o.id))
  )
  const failed = results.find(r => r.error)
  if (failed?.error) throw new Error(failed.error.message)
}

export async function saveSizes(supabase: SupabaseClient, userId: string, sizes: WishlistSize[]) {
  const cleaned = cleanSizes(sizes)
  const { error } = await supabase
    .from('wishlist_settings')
    .upsert({ user_id: userId, sizes: cleaned, updated_at: new Date().toISOString() })
  if (error) throw new Error(error.message)
  return cleaned
}

export async function setItemImage(supabase: SupabaseClient, id: string, imageUrl: string) {
  const { data, error } = await supabase
    .from('wishlist_items')
    .update({ image_url: imageUrl, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw new Error(error.message)
  return data as WishlistItemRow
}

// Asks the server to read the product page and return its main photo, or null
// when the store has none or blocks the lookup.
export async function findImageFor(url: string): Promise<string | null> {
  try {
    const res = await fetch('/api/wishlist/image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    })
    if (!res.ok) return null
    const data = await res.json()
    return typeof data?.imageUrl === 'string' ? data.imageUrl : null
  } catch {
    return null
  }
}
