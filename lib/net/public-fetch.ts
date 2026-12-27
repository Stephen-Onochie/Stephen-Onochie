import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { isPublicAddress } from '@/lib/wishlist/product-image'

// Server-side reads of addresses that came from a form or a scraped posting:
// public hosts only, every redirect re-checked, size and time capped.

const MAX_BYTES = 1_500_000
const MAX_REDIRECTS = 6
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

async function assertPublicHost(url: URL) {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('not a web address')
  if (url.port && url.port !== '80' && url.port !== '443') throw new Error('unusual port')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true })
  if (!addresses.length || !addresses.every(a => isPublicAddress(a.address))) throw new Error('not a public host')
}

async function readCapped(res: Response): Promise<string> {
  const reader = res.body?.getReader()
  if (!reader) return ''
  const decoder = new TextDecoder()
  let text = ''
  let bytes = 0
  while (bytes < MAX_BYTES) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value.byteLength
    text += decoder.decode(value, { stream: true })
  }
  reader.cancel().catch(() => {})
  return text
}

export interface PublicPage {
  body: string
  url: string
  contentType: string
}

/** Null when the site answers with an error; throws when blocked, private or timed out. */
export async function fetchPublic(
  start: string,
  { timeoutMs = 8000, accept = 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8' } = {}
): Promise<PublicPage | null> {
  const signal = AbortSignal.timeout(timeoutMs)
  let current = new URL(start)
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicHost(current)
    const res = await fetch(current, {
      signal,
      redirect: 'manual',
      cache: 'no-store',
      headers: { 'User-Agent': USER_AGENT, Accept: accept, 'Accept-Language': 'en-US,en;q=0.9' },
    })
    const location = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && location) {
      current = new URL(location, current)
      continue
    }
    if (!res.ok) return null
    return { body: await readCapped(res), url: current.toString(), contentType: res.headers.get('content-type') ?? '' }
  }
  return null
}
