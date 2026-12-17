import { describe, expect, it } from 'vitest'
import { isWatchedWrite } from './client'

const at = (p: string) => `https://x.supabase.co${p}`

describe('isWatchedWrite', () => {
  it('watches table writes in any module', () => {
    expect(isWatchedWrite(at('/rest/v1/waves_sessions'), 'POST')).toBe(true)
    expect(isWatchedWrite(at('/rest/v1/reading_books?id=eq.1'), 'PATCH')).toBe(true)
    expect(isWatchedWrite(at('/rest/v1/bubbles?id=eq.1'), 'DELETE')).toBe(true)
  })
  it('ignores reads, auth and modules that report their own failures', () => {
    expect(isWatchedWrite(at('/rest/v1/waves_sessions?select=*'), 'GET')).toBe(false)
    expect(isWatchedWrite(at('/rest/v1/rpc/daily_health_series'), 'POST')).toBe(false)
    expect(isWatchedWrite(at('/auth/v1/token'), 'POST')).toBe(false)
    expect(isWatchedWrite(at('/rest/v1/todos?id=eq.1'), 'PATCH')).toBe(false)
    expect(isWatchedWrite(at('/rest/v1/rpc/complete_task'), 'POST')).toBe(false)
  })
})
