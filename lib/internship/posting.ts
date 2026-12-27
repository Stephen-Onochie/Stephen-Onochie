import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchPublic } from '@/lib/net/public-fetch'
import {
  MIN_POSTING_CHARS,
  UNREAD_FLAG,
  extractPostingText,
  greenhouseApiUrl,
  oracleApiUrl,
  htmlToText,
  linkedinGuestUrl,
  readEligibility,
  workdayApiUrl,
} from './posting-text'

const MAX_POSTING_CHARS = 20_000

async function workdayText(url: string): Promise<string | null> {
  const api = workdayApiUrl(url)
  if (!api) return null
  const page = await fetchPublic(api, { accept: 'application/json' })
  if (!page) return null
  const html = JSON.parse(page.body)?.jobPostingInfo?.jobDescription
  return typeof html === 'string' ? htmlToText(html) : null
}

async function boardJson(url: string | null): Promise<unknown> {
  const page = url ? await fetchPublic(url, { accept: 'application/json' }) : null
  return page ? JSON.parse(page.body) : null
}

async function embeddedBoardText(address: string, html: string): Promise<string | null> {
  const job = (await boardJson(greenhouseApiUrl(address, html))) as { content?: string } | null
  if (job?.content) return htmlToText(htmlToText(job.content))
  const oracle = (await boardJson(oracleApiUrl(address, html))) as { items?: Record<string, unknown>[] } | null
  const item = oracle?.items?.[0]
  if (!item) return null
  return ['ExternalDescriptionStr', 'ExternalResponsibilitiesStr', 'ExternalQualificationsStr', 'CorporateDescriptionStr']
    .map(k => (typeof item[k] === 'string' ? htmlToText(item[k] as string) : ''))
    .filter(Boolean)
    .join('\n\n')
}

/** Plain text of a posting, or null when the site won't give it to a server. */
export async function fetchPostingText(jobUrl: string): Promise<string | null> {
  try {
    const direct = await workdayText(jobUrl)
    if (direct) return direct.slice(0, MAX_POSTING_CHARS)
    const page = await fetchPublic(linkedinGuestUrl(jobUrl) ?? jobUrl)
    if (!page) return null
    // Feed links (go.vansh.nyc) land on the real board only after redirects.
    const moved = page.url !== jobUrl ? await workdayText(page.url) : null
    const board = moved ? null : await embeddedBoardText(page.url, page.body).catch(() => null)
    const text = moved ?? (board && board.length >= MIN_POSTING_CHARS ? board : extractPostingText(page.body))
    return text.length >= MIN_POSTING_CHARS ? text.slice(0, MAX_POSTING_CHARS) : null
  } catch {
    return null
  }
}

export interface PostingCheck {
  id: string
  eligibility_flags: string[]
  eligibility_checked_at: string
  found: boolean
}

export async function savePosting(
  supabase: SupabaseClient,
  userId: string,
  applicationId: string,
  text: string | null,
  pasted = false
): Promise<PostingCheck> {
  const checkedAt = new Date().toISOString()
  const flags = text ? readEligibility(text) : [UNREAD_FLAG]
  if (text) {
    const { error } = await supabase
      .from('internship_postings')
      .upsert({ application_id: applicationId, user_id: userId, content: text, pasted, fetched_at: checkedAt })
    if (error) throw new Error(error.message)
  }
  const { error } = await supabase
    .from('internship_applications')
    .update({ eligibility_flags: flags, eligibility_checked_at: checkedAt })
    .eq('id', applicationId)
    .eq('user_id', userId)
  if (error) throw new Error(error.message)
  return { id: applicationId, eligibility_flags: flags, eligibility_checked_at: checkedAt, found: !!text }
}

/** Reads several postings, a few at a time, stopping early when time runs out. */
export async function checkPostings(
  supabase: SupabaseClient,
  userId: string,
  apps: { id: string; job_url: string | null }[],
  { concurrency = 6, budgetMs = 40_000 } = {}
): Promise<PostingCheck[]> {
  const until = Date.now() + budgetMs
  const queue = [...apps]
  const done: PostingCheck[] = []
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      for (let app = queue.shift(); app && Date.now() < until; app = queue.shift()) {
        const text = app.job_url ? await fetchPostingText(app.job_url) : null
        done.push(await savePosting(supabase, userId, app.id, text))
      }
    })
  )
  return done
}
