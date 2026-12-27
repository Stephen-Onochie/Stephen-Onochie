// Turning a job page into plain text, and reading who may apply from it. Pure,
// so it is unit-tested; the fetching lives in posting.ts.

export const GRADUATION_YEAR = 2029
export const MIN_POSTING_CHARS = 300

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&#39;|&#x27;|&apos;|&rsquo;|&#8217;/gi, "'")
    .replace(/&ndash;|&mdash;|&#8211;|&#8212;/gi, '-')
    .replace(/&bull;|&#8226;/gi, '-')
    .replace(/&amp;/gi, '&')
}

export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style|noscript|svg|head|nav|footer)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<li\b[^>]*>/gi, '\n- ')
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/ul|\/ol|\/section|\/tr)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function jobPostingDescription(html: string): string | null {
  const blocks = Array.from(html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi))
  for (const [, raw] of blocks) {
    try {
      const parsed = JSON.parse(raw)
      const nodes = [parsed, ...(Array.isArray(parsed) ? parsed : []), ...(parsed['@graph'] ?? [])]
      const job = nodes.find(n => [n?.['@type']].flat().includes('JobPosting'))
      if (typeof job?.description === 'string') return job.description
    } catch {
      // A malformed block says nothing about the next one.
    }
  }
  return null
}

// Pages drawn by JavaScript (Apple, IBM and similar) ship the posting as JSON
// inside a script, sometimes escaped twice. Longest pieces win, in page order.
function embeddedDescription(html: string): string | null {
  const scripts = Array.from(html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi), m => m[1])
  const field = /"(?:\w*description|\w*summary|\w*qualifications|\w*responsibilities|\w*requirements)"\s*:\s*"((?:\\.|[^"\\]){120,})"/gi
  const found: string[] = []
  for (const script of scripts) {
    for (const source of [script, script.replace(/\\(["\\])/g, '$1')]) {
      const parts = Array.from(source.matchAll(field), m => {
        try {
          return htmlToText(htmlToText(JSON.parse(`"${m[1]}"`)))
        } catch {
          return ''
        }
      }).filter(Boolean)
      if (parts.length) {
        found.push(...parts)
        break
      }
    }
  }
  const text = Array.from(new Set(found)).join('\n\n')
  return text.length >= MIN_POSTING_CHARS ? text : null
}

export function extractPostingText(html: string): string {
  const structured = jobPostingDescription(html)
  if (structured) {
    // Some boards escape the HTML inside the JSON, so it needs a second pass.
    const once = htmlToText(structured)
    const text = /<\/?(p|li|ul|div|br)\b/i.test(once) ? htmlToText(once) : once
    if (text.length >= MIN_POSTING_CHARS) return text
  }
  const main = html.match(/<main\b[\s\S]*?<\/main>/i)?.[0] ?? html.match(/<body\b[\s\S]*<\/body>/i)?.[0] ?? html
  const visible = htmlToText(main)
  return visible.length >= 1200 ? visible : embeddedDescription(html) ?? visible
}

/** Workday pages are empty shells; the text is in a JSON twin of the page. */
export function workdayApiUrl(address: string): string | null {
  try {
    const url = new URL(address)
    const tenant = url.hostname.match(/^([^.]+)\.wd\d+\.myworkdayjobs\.com$/i)?.[1]
    if (!tenant) return null
    const parts = url.pathname.split('/').filter(Boolean)
    if (/^[a-z]{2}-[a-z]{2}$/i.test(parts[0] ?? '')) parts.shift()
    const [site, ...rest] = parts
    const from = rest.findIndex(p => p === 'job' || p === 'details')
    if (!site || from < 0) return null
    const path = rest.slice(from + 1).filter(p => p !== 'apply')
    return path.length ? `https://${url.hostname}/wday/cxs/${tenant}/${site}/job/${path.join('/')}` : null
  } catch {
    return null
  }
}

/** Company career pages that embed Greenhouse: the page names the board, the
 *  link carries the job id, and Greenhouse serves the text as JSON. */
export function greenhouseApiUrl(address: string, html: string): string | null {
  const direct = address.match(/greenhouse\.io\/(?:embed\/job_app\?for=)?([\w-]+)\/jobs\/(\d+)/i)
  if (direct) return `https://boards-api.greenhouse.io/v1/boards/${direct[1]}/jobs/${direct[2]}`
  const id = address.match(/[?&]gh_jid=(\d+)/i)?.[1]
  const board = html.match(/greenhouse\.io\/embed\/job_(?:board|app)[^"'\s]*?[?&]for=([\w-]+)/i)?.[1]
  return id && board ? `https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${id}` : null
}

/** Oracle Recruiting pages, on Oracle's own host or behind a company domain. */
export function oracleApiUrl(address: string, html: string): string | null {
  const id = address.match(/\/job\/(\d+)/)?.[1]
  const host = address.match(/https:\/\/([\w.-]+\.oraclecloud\.com)/i)?.[1] ?? html.match(/https:\/\/([\w.-]+\.oraclecloud\.com)/i)?.[1]
  const site = html.match(/siteNumber=([\w-]+)/)?.[1] ?? address.match(/\/sites\/(CX[\w-]*)/)?.[1]
  if (!id || !host || !site) return null
  return `https://${host}/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=%22${id}%22,siteNumber=${site}`
}

/** LinkedIn's logged-out copy of a posting, the one the ingestion searches use. */
export function linkedinGuestUrl(address: string): string | null {
  const id = address.match(/linkedin\.com\/jobs\/view\/(?:[^/?]*-)?(\d+)/i)?.[1] ?? address.match(/linkedin\.com\/.*[?&]currentJobId=(\d+)/i)?.[1]
  return id ? `https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${id}` : null
}

/** Stored when the site wouldn't give the posting up, so silence isn't read as "you qualify". */
export const UNREAD_FLAG = 'unread'

/** Flags that say a sophomore probably can't get this one, not just "check this". */
export const BLOCKING_FLAGS = ['upperclass', 'grad_students', 'grad_date']

export function flagKind(flag: string): string {
  return flag.split(':')[0]
}

export function isLikelyIneligible(flags: string[] | null | undefined): boolean {
  return (flags ?? []).some(f => BLOCKING_FLAGS.includes(flagKind(f)))
}

export function flagLabel(flag: string): string {
  const [kind, value] = flag.split(':')
  switch (kind) {
    case UNREAD_FLAG: return 'Read rules yourself'
    case 'citizen': return 'US citizens only'
    case 'upperclass': return 'Juniors and up'
    case 'grad_students': return 'Grad students'
    case 'grad_date': return `Graduating by ${value}`
    default: return flag
  }
}

/** Reads who may apply. Stored as `kind` or `kind:value`. Errs toward silence:
 *  a missed flag costs a look, a wrong one hides a job he could get. */
export function readEligibility(text: string, graduationYear = GRADUATION_YEAR): string[] {
  const flags: string[] = []
  const sentences = text.split(/\n+|(?<=[.;!?])\s+(?=[A-Z])/).map(s => s.trim()).filter(Boolean)

  if (sentences.some(s =>
    /\b(must be|require[sd]?|only|limited to|need(ed)? to be)\b[^.]{0,60}\b(u\.?s\.?|united states) citizen/i.test(s) ||
    /\b(u\.?s\.?|united states) citizen(ship)?\b[^.]{0,40}\b(is |are )?(required|only)\b/i.test(s) ||
    /\b(obtain|maintain|hold|active)\b[^.]{0,50}\bsecurity clearance\b/i.test(s)
  )) flags.push('citizen')

  const younger = /\b(sophomores?|freshm[ae]n|first[- ]year|second[- ]year|underclass|all class years|any (class )?year)\b/i
  if (sentences.some(s =>
    !younger.test(s) &&
    (/\b(rising|current|must be an?|be an?|are an?|as an?|open to|for)\s+(college |university )?(juniors?|seniors?)\b(?!\s+(developer|engineer|level|leader|manager|staff|stakeholder|data|software))/i.test(s) ||
      /\bjunior or senior\b(?!\s+(developer|engineer|level))/i.test(s) ||
      /\bjunior (standing|status|year)\b/i.test(s))
  )) flags.push('upperclass')

  const mentionsBachelor = /\b(bachelor'?s?|undergrad\w*|b\.?s\.?(?![a-z])|ba\/bs)\b/i.test(text)
  if (!mentionsBachelor && sentences.some(s =>
    /\b(pursuing|enrolled in|working toward[s]?|candidates? for)\b[^.]{0,50}\b(master'?s|ph\.?d|m\.?s\.?(?![a-z])|mba|graduate degree)\b/i.test(s)
  )) flags.push('grad_students')

  for (const s of sentences) {
    if (!/\b(graduat\w*|degree completion|expected completion)\b/i.test(s) || /or later|or after|and beyond|onwards?|after (?:\w+ )?20\d\d/i.test(s)) continue
    if (/\brecent(ly)? graduat|graduated\b/i.test(s) && !/graduating|graduation date|expected/i.test(s)) continue
    const years = Array.from(s.matchAll(/\b(20[2-3]\d)\b/g), m => Number(m[1]))
    const latest = Math.max(...years)
    // A lone "Summer 2027" next to "return to school before graduating" is the
    // internship term, not a graduation window.
    if (!years.length || latest >= graduationYear || /return(ing)? to (school|campus|your)/i.test(s)) continue
    if (!/(graduat\w*|completion)[^.]{0,70}20[2-3]\d/i.test(s)) continue
    flags.push(`grad_date:${latest}`)
    break
  }

  return flags
}
