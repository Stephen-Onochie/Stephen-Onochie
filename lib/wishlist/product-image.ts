import { normalizeImageUrl } from './items'

// Finds a product page's main photo from its HTML: the Open Graph image stores
// publish for link previews, then Twitter's, then schema.org Product data.

function decode(value: string) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&#x2F;|&#47;/gi, '/')
    .trim()
}

function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i'))
  return m ? decode(m[1] ?? m[2] ?? m[3] ?? '') : null
}

const META_KEYS = ['og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src']

function fromMeta(html: string): string | null {
  const found = new Map<string, string>()
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = (attr(tag, 'property') ?? attr(tag, 'name') ?? '').toLowerCase()
    const content = attr(tag, 'content')
    if (content && META_KEYS.includes(key) && !found.has(key)) found.set(key, content)
  }
  for (const key of META_KEYS) {
    const hit = found.get(key)
    if (hit) return hit
  }
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    if ((attr(tag, 'rel') ?? '').toLowerCase() === 'image_src') return attr(tag, 'href')
  }
  return null
}

function imageOf(node: unknown): string | null {
  if (typeof node === 'string') return node
  if (Array.isArray(node)) {
    for (const entry of node) {
      const hit = imageOf(entry)
      if (hit) return hit
    }
    return null
  }
  if (node && typeof node === 'object') {
    const obj = node as Record<string, unknown>
    return typeof obj.url === 'string' ? obj.url : typeof obj.contentUrl === 'string' ? obj.contentUrl : null
  }
  return null
}

function productImage(node: unknown, depth = 0): string | null {
  if (!node || typeof node !== 'object' || depth > 4) return null
  if (Array.isArray(node)) {
    for (const entry of node) {
      const hit = productImage(entry, depth + 1)
      if (hit) return hit
    }
    return null
  }
  const obj = node as Record<string, unknown>
  const types = Array.isArray(obj['@type']) ? obj['@type'] : [obj['@type']]
  if (types.some(t => t === 'Product' || t === 'ProductGroup')) {
    const hit = imageOf(obj.image)
    if (hit) return hit
  }
  return productImage(obj['@graph'], depth + 1)
}

function fromJsonLd(html: string): string | null {
  const blocks = html.match(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi) ?? []
  for (const block of blocks) {
    try {
      const hit = productImage(JSON.parse(block.replace(/^<script\b[^>]*>/i, '').replace(/<\/script>$/i, '')))
      if (hit) return hit
    } catch {
      // Malformed JSON-LD is common; skip it.
    }
  }
  return null
}

export function extractProductImage(html: string, pageUrl: string): string | null {
  const raw = fromMeta(html) ?? fromJsonLd(html)
  if (!raw) return null
  try {
    return normalizeImageUrl(new URL(raw, pageUrl).toString())
  } catch {
    return null
  }
}

// The lookup fetches an address the owner typed, from the server. Keep it on
// the public internet: no loopback, private, link-local or metadata ranges.
export function isPublicAddress(ip: string): boolean {
  const v4 = ip.match(/^(?:::ffff:)?(\d+)\.(\d+)\.(\d+)\.(\d+)$/i)
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])]
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false
    if (a === 100 && b >= 64 && b <= 127) return false
    if (a === 169 && b === 254) return false
    if (a === 172 && b >= 16 && b <= 31) return false
    if (a === 192 && (b === 168 || b === 0)) return false
    if (a === 198 && (b === 18 || b === 19)) return false
    return true
  }
  const v6 = ip.toLowerCase()
  if (!v6.includes(':')) return false
  if (v6 === '::' || v6 === '::1') return false
  if (/^f[cd]/.test(v6) || /^fe[89ab]/.test(v6) || v6.startsWith('ff')) return false
  return true
}
