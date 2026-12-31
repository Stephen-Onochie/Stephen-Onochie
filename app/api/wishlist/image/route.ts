import { NextResponse } from 'next/server'
import { normalizeUrl } from '@/lib/wishlist/items'
import { fetchPublic } from '@/lib/net/public-fetch'
import { extractProductImage } from '@/lib/wishlist/product-image'
import { ownerSession } from '@/lib/auth/owner'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// Owner-only: finds the main photo on a gift's product page.
export async function POST(request: Request) {
  const auth = await ownerSession()
  if (!auth.ok) return auth.response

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
