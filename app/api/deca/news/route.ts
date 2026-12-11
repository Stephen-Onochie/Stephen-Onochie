import { NextResponse } from 'next/server'
import { getAuthorizedAppUser } from '@/lib/native-clock/auth'
import { parseRssHeadlines } from '@/lib/native-clock/rss'
import { NEWS_TOPICS } from '@/lib/deca/events'
import type { DecaHeadline } from '@/types/deca'

const PER_TOPIC = 4

async function headlinesFor(query: string): Promise<DecaHeadline[]> {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} when:30d`)}&hl=en-US&gl=US&ceid=US:en`
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Stephen-Onochie-DECA/1.0' },
    next: { revalidate: 10800 },
  })
  if (!res.ok) throw new Error(`news ${res.status}`)
  // Google News titles end in " - Publisher"; split it off so the card can show it separately.
  return parseRssHeadlines(await res.text(), PER_TOPIC).map(h => {
    const cut = h.title.lastIndexOf(' - ')
    return cut > 0
      ? { title: h.title.slice(0, cut), source: h.title.slice(cut + 3), link: h.link, publishedAt: h.publishedAt }
      : { title: h.title, link: h.link, publishedAt: h.publishedAt }
  })
}

export async function GET() {
  const user = await getAuthorizedAppUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const results = await Promise.allSettled(NEWS_TOPICS.map(t => headlinesFor(t.query)))
  const topics: Record<string, DecaHeadline[]> = {}
  NEWS_TOPICS.forEach((t, i) => {
    const r = results[i]
    topics[t.id] = r.status === 'fulfilled' ? r.value.filter(h => /^https?:\/\//.test(h.link)) : []
  })
  return NextResponse.json({ topics })
}
