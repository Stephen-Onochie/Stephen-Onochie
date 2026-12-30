import type { SupabaseClient } from '@supabase/supabase-js'
import { todayEastern } from '@/lib/dates'
import type { HairAngle, HairPhoto, HairPhotoView } from '@/types/hair'

const BUCKET = 'hair-photos'
const SIGNED_URL_TTL = 60 * 60 * 6
const COLUMNS = 'id, angle, path, taken_on, created_at'

async function withUrls(supabase: SupabaseClient, photos: HairPhoto[]): Promise<HairPhotoView[]> {
  if (!photos.length) return []
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(photos.map(p => p.path), SIGNED_URL_TTL)
  if (error) throw error
  const urls = new Map(data.map(d => [d.path, d.signedUrl]))
  return photos.map(p => ({ ...p, url: urls.get(p.path) || null }))
}

export async function fetchHairPhotos(supabase: SupabaseClient): Promise<HairPhotoView[]> {
  const { data, error } = await supabase.from('hair_photos').select(COLUMNS).order('created_at', { ascending: false })
  if (error) throw error
  return withUrls(supabase, data as HairPhoto[])
}

export async function saveHairPhoto(supabase: SupabaseClient, angle: HairAngle, blob: Blob): Promise<void> {
  const { data: auth, error: authError } = await supabase.auth.getUser()
  if (authError) throw authError
  const id = crypto.randomUUID()
  const path = `${auth.user.id}/${id}.jpg`
  const bucket = supabase.storage.from(BUCKET)
  const { error: uploadError } = await bucket.upload(path, blob, { contentType: 'image/jpeg' })
  if (uploadError) throw uploadError
  const { error } = await supabase.from('hair_photos').insert({ id, angle, path, taken_on: todayEastern() })
  if (error) {
    await bucket.remove([path])
    throw error
  }
}

// File first: if the second step fails the row is still listed and can be
// deleted again, instead of leaving a photo nobody can see or remove.
export async function deleteHairPhoto(supabase: SupabaseClient, photo: HairPhoto): Promise<void> {
  const { error: fileError } = await supabase.storage.from(BUCKET).remove([photo.path])
  if (fileError) throw fileError
  const { error } = await supabase.from('hair_photos').delete().eq('id', photo.id)
  if (error) throw error
}
