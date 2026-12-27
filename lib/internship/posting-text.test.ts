import { describe, expect, it } from 'vitest'
import { extractPostingText, greenhouseApiUrl, oracleApiUrl, htmlToText, isLikelyIneligible, linkedinGuestUrl, readEligibility, workdayApiUrl } from './posting-text'

describe('htmlToText', () => {
  it('keeps list items on their own lines and drops scripts', () => {
    expect(htmlToText('<p>Hi&nbsp;there</p><ul><li>One</li><li>Two &amp; three</li></ul><script>x()</script>')).toBe('Hi there\n\n- One\n\n- Two & three')
  })
  it('prefers the structured description, even when its HTML is escaped', () => {
    const body = 'Build things. '.repeat(40)
    const html = `<script type="application/ld+json">${JSON.stringify({ '@type': 'JobPosting', description: `&lt;p&gt;${body}&lt;/p&gt;` })}</script><body>Menu</body>`
    expect(extractPostingText(html)).toBe(body.trim())
  })
})

describe('postings drawn by JavaScript', () => {
  const duties = 'You will build firmware for sensors. '.repeat(12).trim()
  it('reads a description held in script data, plain or double-escaped', () => {
    const data = JSON.stringify({ title: 'Intern', jobDescription: `<p>${duties}</p>` })
    expect(extractPostingText(`<body><div id="root"></div><script>window.d=${data}</script></body>`)).toBe(duties)
    expect(extractPostingText(`<body><script>window.d=JSON.parse(${JSON.stringify(data)})</script></body>`)).toBe(duties)
  })
  it('does not block a posting nobody could read', () => {
    expect(isLikelyIneligible(['unread'])).toBe(false)
  })
})

describe('job board addresses', () => {
  it('maps Workday pages to their JSON', () => {
    expect(workdayApiUrl('https://acme.wd5.myworkdayjobs.com/en-US/Careers/job/Austin/Intern_R1?source=x')).toBe(
      'https://acme.wd5.myworkdayjobs.com/wday/cxs/acme/Careers/job/Austin/Intern_R1'
    )
    expect(workdayApiUrl('https://acme.com/job/1')).toBeNull()
  })
  it('finds the Greenhouse board behind a company page', () => {
    const html = '<script src="https://boards.greenhouse.io/embed/job_board/js?for=acme5"></script>'
    expect(greenhouseApiUrl('https://acme.com/job?gh_jid=616', html)).toBe('https://boards-api.greenhouse.io/v1/boards/acme5/jobs/616')
    expect(greenhouseApiUrl('https://acme.com/job/1', html)).toBeNull()
  })
  it('finds Oracle Recruiting behind a company page', () => {
    const html = '<link href="https://eeho.fa.us2.oraclecloud.com:443/x?siteNumber=CX_45001">'
    expect(oracleApiUrl('https://careers.oracle.com/en/sites/jobsearch/job/345687', html)).toContain(
      'eeho.fa.us2.oraclecloud.com/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=%22345687%22,siteNumber=CX_45001'
    )
  })
  it('maps LinkedIn postings to the logged-out copy', () => {
    expect(linkedinGuestUrl('https://www.linkedin.com/jobs/view/intern-at-acme-4012345678/?trk=1')).toMatch(/jobPosting\/4012345678$/)
  })
})

describe('readEligibility', () => {
  const cases: [string, string[]][] = [
    ['Must be a U.S. citizen.', ['citizen']],
    ['US citizenship is required for this role', ['citizen']],
    ['Ability to obtain a security clearance', ['citizen']],
    ['We welcome applicants regardless of citizenship.', []],
    ['Minimum GPA of 3.0 on a 4.0 scale', []],
    ['A 3.5/4.0 cumulative GPA', []],
    ['GPA of 3.5 preferred', []],
    ['You are a rising senior studying engineering', ['upperclass']],
    ['Open to juniors and seniors', ['upperclass']],
    ['Open to sophomores, juniors and seniors', []],
    ['You will work with senior engineers and junior developers', []],
    ['Work for senior leaders', []],
    ['Currently pursuing a Master’s or PhD in CS'.replace('’', "'"), ['grad_students']],
    ["Pursuing a Bachelor's or Master's degree", []],
    ['Graduating between December 2027 and June 2028', ['grad_date:2028']],
    ['Expected graduation date of May 2029', []],
    ['Expected graduation December 2027 or later', []],
    ['Must return to school after the Summer 2027 internship before graduating', []],
  ]
  it.each(cases)('%s', (text, flags) => {
    expect(readEligibility(text)).toEqual(flags)
  })
  it('treats only class-year rules as blocking', () => {
    expect(isLikelyIneligible(['citizen'])).toBe(false)
    expect(isLikelyIneligible(['grad_date:2028'])).toBe(true)
  })
})
