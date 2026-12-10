import { describe, expect, it } from 'vitest'
import { extractProductImage, isPublicAddress } from './product-image'

const page = 'https://shop.example.com/products/tee'

describe('extractProductImage', () => {
  it('reads og:image in either attribute order', () => {
    expect(extractProductImage('<meta property="og:image" content="https://cdn.example.com/a.jpg?v=1&amp;w=800">', page))
      .toBe('https://cdn.example.com/a.jpg?v=1&w=800')
    expect(extractProductImage("<meta content='https://cdn.example.com/b.jpg' property='og:image'>", page))
      .toBe('https://cdn.example.com/b.jpg')
  })
  it('prefers og over twitter and resolves relative and protocol-relative paths', () => {
    const html = '<meta name="twitter:image" content="/t.jpg"><meta property="og:image" content="//cdn.example.com/o.jpg">'
    expect(extractProductImage(html, page)).toBe('https://cdn.example.com/o.jpg')
    expect(extractProductImage('<meta name="twitter:image" content="/t.jpg">', page)).toBe('https://shop.example.com/t.jpg')
  })
  it('upgrades http photos to https', () => {
    expect(extractProductImage('<meta property="og:image" content="http://cdn.example.com/a.jpg">', page))
      .toBe('https://cdn.example.com/a.jpg')
  })
  it('falls back to schema.org Product data', () => {
    const html = `<script type="application/ld+json">{"@graph":[{"@type":"WebPage"},{"@type":"Product","image":["https://cdn.example.com/p.jpg"]}]}</script>`
    expect(extractProductImage(html, page)).toBe('https://cdn.example.com/p.jpg')
  })
  it('returns null when there is no photo or it is not a web image', () => {
    expect(extractProductImage('<html><head><title>x</title></head></html>', page)).toBeNull()
    expect(extractProductImage('<meta property="og:image" content="javascript:alert(1)">', page)).toBeNull()
    expect(extractProductImage('<meta property="og:image" content="data:image/png;base64,AAAA">', page)).toBeNull()
  })
})

describe('isPublicAddress', () => {
  it('allows public addresses', () => {
    expect(isPublicAddress('23.227.38.65')).toBe(true)
    expect(isPublicAddress('2606:4700::6810:1')).toBe(true)
  })
  it('blocks loopback, private, link-local and metadata ranges', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '0.0.0.0', '100.64.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1']) {
      expect(isPublicAddress(ip), ip).toBe(false)
    }
  })
})
