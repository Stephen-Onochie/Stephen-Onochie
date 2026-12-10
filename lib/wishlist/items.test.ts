import { describe, expect, it } from 'vitest'
import { cleanSizes, normalizeImageUrl, normalizeUrl, validateDraft } from './items'

describe('normalizeUrl', () => {
  it('keeps http and https links', () => {
    expect(normalizeUrl('https://www.gymshark.com/products/x')).toBe('https://www.gymshark.com/products/x')
    expect(normalizeUrl(' http://example.com/a ')).toBe('http://example.com/a')
  })
  it('treats a bare domain as https', () => {
    expect(normalizeUrl('nike.com/t/shoe')).toBe('https://nike.com/t/shoe')
  })
  it('rejects anything that is not a web address', () => {
    expect(normalizeUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeUrl('data:text/html,hi')).toBeNull()
    expect(normalizeUrl('just some words')).toBeNull()
    expect(normalizeUrl('')).toBeNull()
  })
})

describe('validateDraft', () => {
  const base = { category: 'shoes' as const, name: 'Runner', brand: '', detail: '', price: '', url: '', imageUrl: '' }
  it('needs a name', () => {
    expect(validateDraft({ ...base, name: '  ' })).toMatch(/name/)
  })
  it('lets the link be empty but not broken', () => {
    expect(validateDraft(base)).toBeNull()
    expect(validateDraft({ ...base, url: 'javascript:alert(1)' })).toMatch(/link/)
    expect(validateDraft({ ...base, imageUrl: 'javascript:alert(1)' })).toMatch(/photo/)
  })
})

describe('normalizeImageUrl', () => {
  it('keeps https photos and upgrades http', () => {
    expect(normalizeImageUrl('https://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg')
    expect(normalizeImageUrl('http://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg')
  })
  it('rejects anything else', () => {
    expect(normalizeImageUrl('data:image/png;base64,AAAA')).toBeNull()
    expect(normalizeImageUrl('')).toBeNull()
  })
})

describe('cleanSizes', () => {
  it('drops half-filled rows and trims', () => {
    expect(cleanSizes([{ label: ' Tees ', value: ' L ' }, { label: 'Shoes', value: '' }])).toEqual([
      { label: 'Tees', value: 'L' },
    ])
  })
})
