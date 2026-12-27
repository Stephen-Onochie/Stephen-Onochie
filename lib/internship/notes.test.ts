import { describe, expect, it } from 'vitest'
import { mergeBio } from './notes'

const bio = { about: 'Makes $1 widgets.', skills: ['Python', 'SQL'] }

describe('mergeBio', () => {
  it('fills empty notes', () => {
    expect(mergeBio(null, 'Acme', bio)).toBe('**About Acme**\nMakes $1 widgets.\n\n**Skills they hire for**\n- Python\n- SQL')
  })
  it('replaces the old summary and keeps his own notes', () => {
    const once = mergeBio('Ask Pat first', 'Acme', { about: 'Old.', skills: ['C'] }) + '\n\nCall Monday'
    const twice = mergeBio(once, 'Acme', bio)
    expect(twice).toContain('Ask Pat first')
    expect(twice).toContain('Call Monday')
    expect(twice).not.toContain('Old.')
    expect(twice.match(/About Acme/g)).toHaveLength(1)
  })
})
