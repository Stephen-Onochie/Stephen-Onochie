import { describe, expect, it } from 'vitest'
import { downsample, formatAgo, formatUptime, isOnline, normalizePayload, pct, tempTone } from './metrics'
import { generateAgentKey, hashAgentKey, normalizeHost } from './agent'
import { looksLikeGithubToken } from './token'

const NOW = Date.parse('2026-12-13T03:00:00Z')

describe('isOnline', () => {
  it('is online within 35 s of the last push', () => {
    expect(isOnline('2026-12-13T02:59:30Z', NOW)).toBe(true)
    expect(isOnline('2026-12-13T02:59:20Z', NOW)).toBe(false)
    expect(isOnline(null, NOW)).toBe(false)
    expect(isOnline('garbage', NOW)).toBe(false)
  })
})

describe('normalizePayload', () => {
  it('keeps good fields and drops malformed ones', () => {
    const p = normalizePayload({
      recorded_at: '2026-12-13T03:00:00Z',
      uptime_s: 90061,
      cpu: { temp_c: 41.5, load_pct: 'high' },
      ram: { used_gb: 6, total_gb: 0 },
      disks: [{ letter: 'C', used_gb: 200, total_gb: 931 }],
      fans: 'none',
    })
    expect(p.cpu?.temp_c).toBe(41.5)
    expect(p.cpu?.load_pct).toBeUndefined()
    expect(p.ram).toBeUndefined()
    expect(p.fans).toBeUndefined()
    expect(p.disks?.[0].letter).toBe('C')
  })

  it('never throws', () => {
    expect(normalizePayload(null).recorded_at).toBe('')
    expect(normalizePayload('x').recorded_at).toBe('')
  })
})

describe('formatting', () => {
  it('formats uptime and age', () => {
    expect(formatUptime(90061)).toBe('1d 1h')
    expect(formatUptime(3700)).toBe('1h 1m')
    expect(formatUptime(undefined)).toBeNull()
    expect(formatAgo('2026-12-13T02:59:50Z', NOW)).toBe('10s ago')
    expect(formatAgo('2026-12-13T02:00:00Z', NOW)).toBe('1h ago')
    expect(formatAgo(null, NOW)).toBe('never')
  })

  it('computes percent and temperature tone', () => {
    expect(pct(4, 16)).toBe(25)
    expect(pct(1, 0)).toBe(0)
    expect(tempTone(50)).toBe('ok')
    expect(tempTone(75)).toBe('warm')
    expect(tempTone(90)).toBe('hot')
  })

  it('downsamples but keeps the newest point', () => {
    const rows = Array.from({ length: 1000 }, (_, i) => i)
    const out = downsample(rows, 100)
    expect(out.length).toBeLessThanOrEqual(101)
    expect(out[0]).toBe(0)
    expect(out[out.length - 1]).toBe(999)
  })
})

describe('agent keys', () => {
  it('hashes keys the same way Postgres does (hex sha256 of UTF-8)', () => {
    expect(hashAgentKey('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
    const { key, hash, hint } = generateAgentKey()
    expect(key.startsWith('cnk_')).toBe(true)
    expect(hash).toBe(hashAgentKey(key))
    expect(hint).toBe(key.slice(-4))
  })

  it('normalizes host names', () => {
    expect(normalizeHost(' stephenpc ')).toBe('STEPHENPC')
    expect(normalizeHost('bad host')).toBeNull()
    expect(normalizeHost('')).toBeNull()
  })
})

describe('looksLikeGithubToken', () => {
  it('accepts fine-grained and classic tokens only', () => {
    expect(looksLikeGithubToken('github_pat_' + 'a'.repeat(40))).toBe(true)
    expect(looksLikeGithubToken('ghp_' + 'A'.repeat(36))).toBe(true)
    expect(looksLikeGithubToken('hello')).toBe(false)
    expect(looksLikeGithubToken('ghp_short')).toBe(false)
  })
})
