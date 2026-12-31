import { execFileSync } from 'child_process'
import { existsSync, readFileSync, statSync } from 'fs'
import { describe, expect, it } from 'vitest'

const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter(f => f && existsSync(f))

// Routes anyone may call. Adding one here is a decision to make it public.
const PUBLIC_ROUTES = [
  'app/api/github/route.ts',
  'app/api/internship/resume-file/route.ts', // single-use file token
  'app/api/internship/unsubscribe/route.ts', // signed token
  'app/api/public/current-book/route.ts',
  'app/api/public/current-watch/route.ts',
  'app/api/public/public-view/route.ts',
  'app/api/public/track-click/route.ts',
  'app/api/wishlist/claim/route.ts',
]
const GUARD = /await (?:ownerSession|requireOwner|requireUser|getAuthorizedAppUser|authorizeIngest)\(|denyUnlessCron\(request\)|sameSecret\(/

describe('api routes', () => {
  const routes = files.filter(f => /^app\/api\/.*route\.tsx?$/.test(f))
  it.each(routes.filter(f => !PUBLIC_ROUTES.includes(f)))('%s checks its caller', file => {
    expect(readFileSync(file, 'utf8')).toMatch(GUARD)
  })
  it('lists only routes that exist', () => {
    expect(PUBLIC_ROUTES.filter(f => !routes.includes(f))).toEqual([])
  })
  it('decides ownership in one place', () => {
    const strays = files.filter(
      f => /^(?:app|lib|components|middleware)/.test(f) && /\.tsx?$/.test(f) && !/\.test\.ts$|^lib\/auth\/access/.test(f) &&
        readFileSync(f, 'utf8').includes('process.env.ALLOWED_EMAIL')
    )
    expect(strays).toEqual([])
  })
})

const SECRETS: [string, RegExp][] = [
  ['Google key', /AIza[\w-]{35}/],
  ['Anthropic key', /sk-ant-[\w-]{20,}/],
  ['OpenRouter key', /sk-or-v1-[0-9a-f]{32,}/],
  ['Supabase secret key', /sb_secret_[\w-]{20,}/],
  ['GitHub token', /gh[pousr]_\w{36}|github_pat_\w{40,}/],
  ['Resend key', /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{20,}/],
  ['Plaid token', /access-(?:sandbox|development|production)-[0-9a-f-]{36}/],
  ['Private key', /-----BEGIN (?:\w+ )*PRIVATE KEY-----/],
  ['Signed token', /eyJ[\w-]{15,}\.eyJ[\w-]{15,}\.[\w-]{20,}/],
]

it('has no secrets in the repo', () => {
  const found: string[] = []
  for (const f of files) {
    if (/(^|\/)\.env(?!\.example$)/.test(f)) found.push(`${f}: env file`)
    if (/\.(?:png|jpe?g|webp|gif|ico|woff2?|pdf|mp4|glb)$/.test(f) || !statSync(f).isFile() || statSync(f).size > 2_000_000) continue
    const text = readFileSync(f, 'utf8')
    for (const [name, re] of SECRETS) if (re.test(text)) found.push(`${f}: ${name}`)
  }
  expect(found).toEqual([])
})
