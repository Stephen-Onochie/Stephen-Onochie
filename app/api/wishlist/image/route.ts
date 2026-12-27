import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { normalizeUrl } from '@/lib/wishlist/items'
import { fetchPublic } from '@/lib/net/public-fetch'
import { extractProductImage } from '@/lib/wishlist/product-image'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// Owner-only: finds the main photo on a gift's product page.
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const payload = await request.json().catch(() => null)
  const url = typeof payload?.url === 'string' ? normalizeUrl(payload.url) : null
  if (!url) return NextResponse.json({ error: 'Not a web address' }, { status: 400 })

  try {
    const page = await fetchPublic(url)
    const html = page?.contentType.includes('html') ? page : null
    return NextResponse.json({ imageUrl: html ? extractProductImage(html.body, html.url) : null })
  } catch {
    // Blocked, timed out, or not a public host: the gift simply has no photo yet.
    return NextResponse.json({ imageUrl: null })
  }
}
