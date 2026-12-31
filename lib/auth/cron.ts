import { timingSafeEqual } from 'crypto'
import { NextResponse } from 'next/server'

export function sameSecret(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/** Null when the caller holds CRON_SECRET. A missing secret refuses everyone. */
export function denyUnlessCron(request: Request): NextResponse | null {
  const secret = process.env.CRON_SECRET
  if (secret && sameSecret(request.headers.get('authorization'), `Bearer ${secret}`)) return null
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}
