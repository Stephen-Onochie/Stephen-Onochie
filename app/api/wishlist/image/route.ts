import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { normalizeUrl } from '@/lib/wishlist/items'
import { extractProductImage, isPublicAddress } from '@/lib/wishlist/product-image'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const MAX_BYTES = 1_500_000
const MAX_REDIRECTS = 4
const TIMEOUT_MS = 8000

async function assertPublicHost(url: URL) {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('not a web address')
  if (url.port && url.port !== '80' && url.port !== '443') throw new Error('unusual port')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true })
  if (!addresses.length || !addresses.every(a => isPublicAddress(a.address))) throw new Error('not a public host')
}

// Reads at most MAX_BYTES: the photo tags sit in <head>.
async function readCapped(res: Response): Promise<string> {
  const reader = res.body?.getReader()
  if (!reader) return ''
  const decoder = new TextDecoder()
  let html = ''
  let bytes = 0
  while (bytes < MAX_BYTES) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value.byteLength
    html += decoder.decode(value, { stream: true })
  }
  reader.cancel().catch(() => {})
  return html
}

async function fetchProductPage(start: string, signal: AbortSignal): Promise<{ html: string; url: string } | null> {
  let current = new URL(start)
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicHost(current)
    const res = await fetch(current, {
      signal,
      redirect: 'manual',
      cache: 'no-store',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    })
    const location = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && location) {
      current = new URL(location, current)
      continue
    }
    if (!res.ok) return null
    if (!(res.headers.get('content-type') ?? '').includes('html')) return null
    return { html: await readCapped(res), url: current.toString() }
  }
  return null
}

// Owner-only: finds the main photo on a gift's product page.
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const payload = await request.json().catch(() => null)
  const url = typeof payload?.url === 'string' ? normalizeUrl(payload.url) : null
  if (!url) return NextResponse.json({ error: 'Not a web address' }, { status: 400 })

  try {
    const page = await fetchProductPage(url, AbortSignal.timeout(TIMEOUT_MS))
    return NextResponse.json({ imageUrl: page ? extractProductImage(page.html, page.url) : null })
  } catch {
    // Blocked, timed out, or not a public host: the gift simply has no photo yet.
    return NextResponse.json({ imageUrl: null })
  }
}
