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

async function readUpTo(res: Response, maxBytes: number): Promise<{ bytes: Buffer; complete: boolean }> {
  const reader = res.body?.getReader()
  if (!reader) return { bytes: Buffer.alloc(0), complete: true }
  const chunks: Uint8Array[] = []
  let size = 0
  let complete = false
  while (size < maxBytes) {
    const { done, value } = await reader.read()
    if (done) {
      complete = true
      break
    }
    size += value.byteLength
    chunks.push(value)
  }
  reader.cancel().catch(() => {})
  return { bytes: Buffer.concat(chunks), complete }
}

export interface PublicPage {
  body: string
  url: string
  contentType: string
}

async function openPublic(start: string, timeoutMs: number, accept: string): Promise<{ res: Response; url: string } | null> {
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
    return { res, url: current.toString() }
  }
  return null
}

/** Null when the site answers with an error; throws when blocked, private or timed out. */
export async function fetchPublic(
  start: string,
  { timeoutMs = 8000, accept = 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8' } = {}
): Promise<PublicPage | null> {
  const hit = await openPublic(start, timeoutMs, accept)
  if (!hit) return null
  const { bytes } = await readUpTo(hit.res, MAX_BYTES)
  return { body: new TextDecoder().decode(bytes), url: hit.url, contentType: hit.res.headers.get('content-type') ?? '' }
}

/** Same guards for a file. Null when it errors or is larger than maxBytes. */
export async function fetchPublicBytes(
  start: string,
  { timeoutMs = 8000, accept = '*/*', maxBytes = MAX_BYTES } = {}
): Promise<{ bytes: Buffer; contentType: string } | null> {
  const hit = await openPublic(start, timeoutMs, accept)
  if (!hit) return null
  const { bytes, complete } = await readUpTo(hit.res, maxBytes + 1)
  if (!complete || bytes.length > maxBytes) return null
  return { bytes, contentType: hit.res.headers.get('content-type') ?? '' }
}
