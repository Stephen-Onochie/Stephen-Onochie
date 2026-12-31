import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isOwner, needsSecondFactor, safeNextPath } from './access'
import { denyUnlessCron } from './cron'

const token = (aal: string) => `h.${Buffer.from(JSON.stringify({ aal, name: 'Ọ' })).toString('base64url')}.s`

beforeEach(() => {
  vi.stubEnv('ALLOWED_EMAIL', '')
  vi.stubEnv('HEALTH_USER_ID', '')
  vi.stubEnv('CRON_SECRET', '')
})
afterEach(() => vi.unstubAllEnvs())

describe('isOwner', () => {
  it('denies everyone when nothing is configured', () => {
    expect(isOwner({ id: 'a', email: 'a@b.c' })).toBe(false)
  })
  it('matches the email when set, ignoring the id', () => {
    vi.stubEnv('ALLOWED_EMAIL', 'me@x.com')
    vi.stubEnv('HEALTH_USER_ID', 'u1')
    expect(isOwner({ id: 'u2', email: 'Me@x.com' })).toBe(true)
    expect(isOwner({ id: 'u1', email: 'other@x.com' })).toBe(false)
    expect(isOwner({ id: 'u1' })).toBe(false)
  })
  it('falls back to the owner id', () => {
    vi.stubEnv('HEALTH_USER_ID', 'u1')
    expect(isOwner({ id: 'u1' })).toBe(true)
    expect(isOwner({ id: 'u2' })).toBe(false)
    expect(isOwner(null)).toBe(false)
  })
})

describe('needsSecondFactor', () => {
  const enrolled = { id: 'u', factors: [{ status: 'verified' }] }
  it('asks nothing until a device is verified', () => {
    expect(needsSecondFactor({ id: 'u' }, token('aal1'))).toBe(false)
    expect(needsSecondFactor({ id: 'u', factors: [{ status: 'unverified' }] }, token('aal1'))).toBe(false)
  })
  it('requires aal2 once enrolled, and treats a bad token as unverified', () => {
    expect(needsSecondFactor(enrolled, token('aal1'))).toBe(true)
    expect(needsSecondFactor(enrolled, token('aal2'))).toBe(false)
    expect(needsSecondFactor(enrolled, null)).toBe(true)
    expect(needsSecondFactor(enrolled, 'junk')).toBe(true)
  })
})

describe('safeNextPath', () => {
  it('keeps same-site paths', () => {
    expect(safeNextPath('/apps/study?tab=today')).toBe('/apps/study?tab=today')
  })
  it.each(['https://evil.com', '//evil.com', '/\\evil.com', '/\t/evil.com', '/x/..//evil.com', 'javascript:alert(1)', '', null])(
    'rejects %s',
    next => expect(safeNextPath(next)).toBe('/apps')
  )
})

describe('denyUnlessCron', () => {
  const call = (auth?: string) => denyUnlessCron(new Request('https://x', { headers: auth ? { authorization: auth } : {} }))
  it('refuses everyone when the secret is missing', () => {
    expect(call('Bearer ')?.status).toBe(401)
    expect(call('Bearer undefined')?.status).toBe(401)
  })
  it('lets only the secret through', () => {
    vi.stubEnv('CRON_SECRET', 's3cret')
    expect(call('Bearer s3cret')).toBeNull()
    expect(call('Bearer nope')?.status).toBe(401)
    expect(call()?.status).toBe(401)
  })
})
