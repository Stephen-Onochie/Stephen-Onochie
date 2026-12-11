// Facts checked against deca.org and indianadeca.org on 2026-12-11.
export const CHECKED_ON = '2026-12-11'

// Stephen planned around Jan 20; Indiana Collegiate DECA lists the state
// conference itself on Jan 30. The countdown targets the earlier date so prep
// finishes either way.
export const PREP_DEADLINE = '2027-01-20'
export const SCDC = {
  date: '2027-01-30',
  label: 'Indiana Collegiate DECA SCDC',
  place: 'Butler University, Indianapolis',
  url: 'https://www.indianadeca.org/cscdc',
}
export const ICDC = {
  date: '2027-04-09',
  label: 'Collegiate DECA ICDC',
  place: 'JW Marriott Austin, TX · Apr 9–12, 2027',
  url: 'https://www.deca.org/cicdc',
  note: 'Prepared-event submissions open Mar 11–22, 2027. Indiana requires competing at SCDC first.',
}

export interface EventLink {
  label: string
  url: string
}

export interface EventInfo {
  id: string
  name: string
  kind: string
  who: string
  facts: { label: string; value: string }[]
  howToWin: string[]
  links: EventLink[]
  flag?: string
}

const CDN = 'https://cdn.prod.website-files.com/635c470cc81318fc3e9c1e0e'

export const EVENTS: EventInfo[] = [
  {
    id: 'sml',
    name: 'Sales Management and Leadership',
    kind: 'Individual case study · Marketing exam',
    who: 'You, solo',
    facts: [
      { label: 'Prep', value: '30 min' },
      { label: 'In the room', value: '15 min' },
      { label: 'Cases', value: '1 (2nd for finalists)' },
      { label: 'Exam', value: 'Collegiate Marketing' },
    ],
    howToWin: [
      'You are the sales manager running a meeting with your reps (the judges). Lead it: purpose, problem, plan, owners, metrics.',
      'Performance indicators are not announced in advance. Hit every PI listed on your case by name, in order.',
      'Give 3 concrete strategies, each with a KPI and a timeline. Offer a pilot before a full rollout.',
      'Ask the judges a question or two and use their answers. It is a meeting, not a speech.',
      'Close by summarizing decisions, who owns what, and when you will check in.',
    ],
    links: [
      { label: 'Event page', url: 'https://www.deca.org/compete/col-sales-management-and-leadership' },
      { label: 'Guidelines (PDF)', url: `${CDN}/6a8878185da74056f94da8a7_Collegiate%20DECA-26-Guide-Individual%20Case%20Study-BW.pdf` },
      { label: 'Marketing performance indicators', url: `${CDN}/6a887bd5b1984055c5bac825_2026_Collegiate_Marketing_PI.pdf` },
      { label: 'Official sample exam', url: `${CDN}/6a887be7c6c9120c7c7404f4_2026_Collegiate_Marketing_Exam.pdf` },
      { label: '2026 sample case', url: `${CDN}/6aff3246f2d55982a4608368_COL_SML_2026_Association_Event_1_Sample.pdf` },
      { label: '2023 case (RECLAIM flooring)', url: `${CDN}/64beb229150c7d417337beb8_COL_SMM_23_Association_Event_1.pdf` },
      { label: '2022 case (ROYAL FURNITURE)', url: `${CDN}/64beb1fe7c8df086b73f5fc4_COL_SMM_22_Association_Event_1.pdf` },
      { label: '2021 case (ABOVE STANDARD)', url: `${CDN}/63c750b0848bb72de236a628_COL_SMM_2021_Association_Event_1.pdf` },
      { label: '2020 case (ENCOMPASS INSURANCE)', url: `${CDN}/63c751a4b35b26ab45e78fff_COL_SMM_2020_Association_Event_1.pdf` },
    ],
  },
  {
    id: 'gyb',
    name: 'Entrepreneurship: Growing Your Business',
    kind: 'Prepared business presentation',
    who: 'You + Alex (1–3 students)',
    facts: [
      { label: 'Written plan', value: 'Up to 15 pages' },
      { label: 'With judge', value: '15 min' },
      { label: 'Judge plays', value: 'Potential investor' },
      { label: 'Scoring', value: 'Written 50 + presentation 50' },
    ],
    howToWin: [
      'Structure the plan around growth: where the business is now, the expansion opportunity, the new-market analysis, the marketing plan, and the money.',
      'Show real numbers from the business so far: revenue, customers, costs. The judge is deciding whether to invest.',
      'Run the Penalty Point Checklist before you submit. Format mistakes cost points before you say a word.',
      'Split the talk with Alex: one owns the opportunity and market, the other owns operations and financials. Both answer questions.',
    ],
    flag: 'This event is only for a business that is already operating, and in the past the guidelines required every competitor to be a documented owner/operator. A new idea like the game-day concessions concept belongs in Starting a Business. Confirm with your advisor which business you are entering (e.g. SBS Digital) and that both of you qualify.',
    links: [
      { label: 'Event page', url: 'https://www.deca.org/compete/col-entrepreneurship-growing-your-business' },
      { label: 'Guidelines (PDF)', url: `${CDN}/6a88855d642af527ba7c2581_Collegiate%20DECA-26-Guide-Entre%20Growing%20Your%20Business-BW.pdf` },
      { label: 'Sample event', url: `${CDN}/6a88854b83df0d952cabeb34_ENGB-1.pdf` },
      { label: 'Penalty Point Checklist', url: `${CDN}/6a887a9ec6c9120c7c73c5f9_2026%20Penalty%20Point%20Checklist%20.pdf` },
      { label: 'Statement of Assurances', url: `${CDN}/6a8878d514da2af3947374a1_2026%20Fillable%20PE%20Statment%20of%20Assurances.pdf` },
    ],
  },
]

export const PREP_PLAN: { when: string; what: string }[] = [
  { when: 'Daily', what: 'One 15-minute exam session here. Clear your misses before new ground.' },
  { when: 'This week', what: 'Read the 2026 sample case and the Marketing PI list. Build your meeting template.' },
  { when: 'Over break', what: '2–3 timed cases a week: 30 min prep, 15 min out loud with someone playing your reps.' },
  { when: 'Weekly', what: 'Read one item from the News tab and write one line you could say to a judge.' },
  { when: 'Mid-January', what: 'Two full mock runs judged by a Purdue DECA member or advisor. Lock the GYB written entry with Alex.' },
]

export const COMPETITION_LINKS: EventLink[] = [
  { label: 'DECA Direct: competition advice', url: 'https://www.decadirect.org/category/compete' },
  { label: 'Excelling in collegiate role-plays', url: 'https://www.decadirect.org/articles/excelling-in-collegiate-deca-role-plays' },
  { label: 'All DECA resources', url: 'https://www.deca.org/resources' },
]

export interface NewsTopic {
  id: string
  title: string
  query: string
  angle: string
}

// Each angle is a line of thinking to bring to a judge; the headlines under it
// come live from Google News so the examples stay current.
export const NEWS_TOPICS: NewsTopic[] = [
  {
    id: 'ai-sales',
    title: 'AI in the sales team',
    query: 'AI sales reps SDR automation',
    angle: 'AI now writes outreach and scores leads. A manager\'s job shifts to coaching judgment, discovery and relationships. Propose AI for the busywork and people for the conversations.',
  },
  {
    id: 'comp-plans',
    title: 'Sales compensation and quotas',
    query: 'sales compensation plan quota attainment',
    angle: 'Comp plans drive behavior. If a case has reps chasing the wrong deals, fix the incentive (spiffs, accelerators, margin-based commission) rather than just telling reps to change.',
  },
  {
    id: 'retention',
    title: 'Sales talent and turnover',
    query: 'sales rep turnover retention burnout',
    angle: 'Replacing a rep costs months of ramp time. Recognition, clear career paths and coaching are cheaper than rehiring. Use this when a case has morale or turnover problems.',
  },
  {
    id: 'hybrid',
    title: 'Remote and hybrid selling',
    query: 'hybrid selling remote sales team',
    angle: 'Buyers now research alone and meet virtually. Pair video selling with selective in-person visits, and keep remote reps connected through call reviews and shared wins.',
  },
  {
    id: 'cx',
    title: 'Customer retention and expansion',
    query: 'customer retention net revenue retention B2B',
    angle: 'Keeping and growing customers is usually cheaper than winning new ones. Put follow-up, check-ins and upsell plays into every strategy.',
  },
  {
    id: 'pricing',
    title: 'Pricing pressure and discounting',
    query: 'B2B pricing discounting margins inflation',
    angle: 'When buyers push on price, sell value and ROI first. Protect margin with discount approval rules and give-gets (a longer term in exchange for a lower price).',
  },
]
