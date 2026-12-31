import { NextResponse } from 'next/server'
import { searchTitles, TmdbNotConfiguredError } from '@/lib/watchlist/tmdb'
import { ownerSession } from '@/lib/auth/owner'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const auth = await ownerSession()
  if (!auth.ok) return auth.response

  const q = new URL(request.url).searchParams.get('q')?.trim()
  if (!q) return NextResponse.json({ results: [] })

  try {
    return NextResponse.json({ results: await searchTitles(q) })
  } catch (err) {
    if (err instanceof TmdbNotConfiguredError) {
      return NextResponse.json({ error: 'TMDB is not configured on the server.' }, { status: 503 })
    }
    console.error('watchlist search failed:', err)
    return NextResponse.json({ error: 'Search failed' }, { status: 502 })
  }
}
