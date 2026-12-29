// ── Enums (mirror the DB check constraints) ─────────────────────────────────
export type CityTag = 'indy' | 'chicago' | 'austin' | 'remote' | 'other'
export type Lane = 'lane1_program' | 'lane2_portal' | 'lane3_startup'
export type RoleType =
  | 'swe'
  | 'embedded'
  | 'backend'
  | 'robotics'
  | 'ml'
  | 'hardware'
  | 'product'
  | 'other'
export type Stage = 'wishlist' | 'applied' | 'oa' | 'interview' | 'offer' | 'closed'
export type ClosedReason = 'rejected' | 'withdrawn' | 'ghosted' | 'accepted_other'
export type Priority = 'high' | 'medium' | 'low'
export type ReferralStatus = 'none' | 'seeking' | 'secured'
export type ResumeVersion = 'compe' | 'data' | 'sales' | 'tailored' | 'other'
export type CreatedVia = 'manual' | 'ingestion'

export type AtsPlatform = 'greenhouse' | 'lever' | 'ashby'

export type ContactSource = 'purdue' | 'nsbe' | 'career_fair' | 'cold' | 'event' | 'other'
export type PipelineState = 'contacted' | 'replied' | 'call_done' | 'referred' | 'dormant'

export type InterviewType = 'oa' | 'phone' | 'technical' | 'onsite' | 'behavioral'
export type InterviewOutcome = 'passed' | 'failed' | 'pending' | 'no_show' | 'cancelled'

export type DocumentType = 'resume' | 'cover_letter' | 'other'

// ── Ordered stage / state lists for the boards ──────────────────────────────
export const STAGES: Stage[] = ['wishlist', 'applied', 'oa', 'interview', 'offer', 'closed']
export const PIPELINE_STATES: PipelineState[] = [
  'contacted',
  'replied',
  'call_done',
  'referred',
  'dormant',
]

export const STAGE_LABELS: Record<Stage, string> = {
  wishlist: 'Wishlist',
  applied: 'Applied',
  oa: 'OA',
  interview: 'Interview',
  offer: 'Offer',
  closed: 'Closed',
}

export const PIPELINE_LABELS: Record<PipelineState, string> = {
  contacted: 'Contacted',
  replied: 'Replied',
  call_done: 'Call Done',
  referred: 'Referred',
  dormant: 'Dormant',
}

export const LANE_LABELS: Record<Lane, string> = {
  lane1_program: 'Lane 1 · Program',
  lane2_portal: 'Lane 2 · Portal',
  lane3_startup: 'Lane 3 · Startup',
}

export const LANE_SHORT: Record<Lane, string> = {
  lane1_program: 'L1',
  lane2_portal: 'L2',
  lane3_startup: 'L3',
}

export const CITY_LABELS: Record<CityTag, string> = {
  indy: 'Indy',
  chicago: 'Chicago',
  austin: 'Austin',
  remote: 'Remote',
  other: 'Other',
}

export const ROLE_TYPE_LABELS: Record<RoleType, string> = {
  swe: 'SWE',
  embedded: 'Embedded',
  backend: 'Backend',
  robotics: 'Robotics',
  ml: 'ML',
  hardware: 'Hardware',
  product: 'Product',
  other: 'Other',
}

export const PRIORITY_LABELS: Record<Priority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
}

export const REFERRAL_LABELS: Record<ReferralStatus, string> = {
  none: 'None',
  seeking: 'Seeking',
  secured: 'Secured',
}

export const RESUME_VERSION_LABELS: Record<ResumeVersion, string> = {
  tailored: 'Tailored',
  compe: 'CompE',
  data: 'Data',
  sales: 'Sales',
  other: 'Other',
}

export const CONTACT_SOURCE_LABELS: Record<ContactSource, string> = {
  purdue: 'Purdue',
  nsbe: 'NSBE',
  career_fair: 'Career Fair',
  cold: 'Cold',
  event: 'Event',
  other: 'Other',
}

export const INTERVIEW_TYPE_LABELS: Record<InterviewType, string> = {
  oa: 'OA',
  phone: 'Phone Screen',
  technical: 'Technical',
  onsite: 'Onsite',
  behavioral: 'Behavioral',
}

// ── Row types ───────────────────────────────────────────────────────────────
export interface Application {
  id: string
  user_id: string
  company: string
  role_title: string
  job_url: string | null
  location: string | null
  city_tag: CityTag
  lane: Lane
  role_type: RoleType
  stage: Stage
  closed_reason: ClosedReason | null
  priority: Priority
  is_paid_confirmed: boolean
  deadline: string | null
  applied_at: string | null
  referral_status: ReferralStatus
  notes: string | null
  sort_order: number
  season: string | null
  work_auth_flag: boolean
  created_via: CreatedVia
  source: string | null
  focus_area_id: string | null
  /** When the ingestion scan found the posting; null for manual adds. */
  scraped_at: string | null
  /** When the source says the job was posted; null for manual adds and pre-feature scans. */
  posted_at: string | null
  /** Restored from Expired by hand, so it no longer auto-expires. */
  expiry_kept: boolean
  /** Cleared out of the Expired tab; kept only so the scan's dedupe still sees it. */
  expiry_cleared_at: string | null
  /** Which resume went out with it. */
  resume_version: ResumeVersion | null
  /** Who may apply, read from the posting: `kind` or `kind:value` (posting-text.ts). */
  eligibility_flags: string[]
  eligibility_checked_at: string | null
  /** The stage a closed card was in when it closed; set by a database trigger. */
  closed_from: Exclude<Stage, 'closed'> | null
  created_at: string
  updated_at: string
}

export interface Contact {
  id: string
  user_id: string
  name: string
  company: string | null
  role_title: string | null
  linkedin_url: string | null
  email: string | null
  source: ContactSource
  pipeline_state: PipelineState
  next_action: string | null
  next_action_date: string | null
  linked_application_id: string | null
  notes: string | null
  sort_order: number
  created_at: string
  updated_at: string
}

export interface Interview {
  id: string
  user_id: string
  application_id: string
  type: InterviewType
  scheduled_at: string
  duration_mins: number
  prep_notes: string | null
  outcome: InterviewOutcome | null
  created_at: string
  updated_at: string
}

export interface ActivityEvent {
  id: string
  user_id: string
  application_id: string | null
  contact_id: string | null
  event_type: string
  description: string
  created_at: string
}

export interface InternshipDocument {
  id: string
  user_id: string
  application_id: string
  label: string
  file_url: string | null
  external_url: string | null
  type: DocumentType
  /** Waiting to be copied to OneDrive while set. */
  sync_token: string | null
  synced_at: string | null
  replaces_synced: boolean
  created_at: string
}

export interface InternshipProfile {
  user_id: string
  content: string
  previous_content: string | null
  updated_at: string
}

export interface ProjectIdea {
  id: string
  title: string
  skills: string[]
  /** Estimated build time, 35 days at most. */
  build_days: number
  /** Targets to hit while building it, not results. */
  objectives: string[]
  status: 'idea' | 'building' | 'done' | 'dismissed'
  created_at: string
  done_at: string | null
  application_ids: string[]
  /** Unapplied postings that ask for at least two of its skills. */
  helps: number
}

export interface TailorResult {
  document: InternshipDocument
  track: 'engineering' | 'consulting' | 'sales'
  /** The card's notes with the company summary merged in. */
  notes: string
  /** Set when the card's own link was blocked and a copy of the posting was used. */
  posting_copy_url: string | null
  onedrive: 'sent' | 'not_connected' | 'failed'
  ideas: number
  matched: string[]
  gaps: string[]
  removed: string[]
  trimmed: number
  eligibility_flags: string[]
  eligibility_checked_at: string | null
}

export type ResponseKind = 'confirmation' | 'rejection' | 'assessment' | 'interview' | 'offer' | 'other'
export type ResponseStatus = 'applied' | 'review' | 'no_change' | 'undone' | 'dismissed'

/** One company email the scheduled scan found. */
export interface EmailResponse {
  id: string
  user_id: string
  message_id: string
  company: string
  role_title: string | null
  kind: ResponseKind
  summary: string
  email_url: string | null
  received_at: string
  application_id: string | null
  status: ResponseStatus
  new_stage: Stage | null
  created_at: string
}

export interface Task {
  id: string
  user_id: string
  application_id: string | null
  contact_id: string | null
  title: string
  due_date: string | null
  done: boolean
  created_at: string
}

export interface WeeklyGoal {
  id: string
  user_id: string
  week_start: string
  target_apps: number
  created_at: string
}

export interface InternshipSettings {
  user_id: string
  email_nudges_enabled: boolean
  email_subscribed: boolean
  digest_email: string | null
  /** Days a scraped wishlist card may sit unapplied before it moves to Expired. */
  expiry_days: number
  /** Printed on tailored resumes exactly as typed; blank leaves GPA off. */
  resume_gpa_line: string
  /** How many of each kind Today's 5 lines up. */
  daily_engineering: number
  daily_sales: number
  /** Skip scanned postings outside the US, and hide any already on the board. */
  us_only: boolean
  created_at: string
  updated_at: string
}

// ── Insert / patch shapes ───────────────────────────────────────────────────
export type ApplicationInsert = Partial<
  Omit<Application, 'id' | 'user_id' | 'created_at' | 'updated_at'>
> & {
  company: string
  role_title: string
}

export type ContactInsert = Partial<
  Omit<Contact, 'id' | 'user_id' | 'created_at' | 'updated_at'>
> & {
  name: string
}

// ── Ingestion ───────────────────────────────────────────────────────────────
export interface Target {
  id: string
  user_id: string
  company: string
  ats_platform: AtsPlatform | null
  ats_slug: string | null
  careers_url: string | null
  active: boolean
  focus_area_id: string | null
  notes: string | null
  created_at: string
}

export interface FocusAreaLink {
  label: string
  url: string
}

/** A field being explored (Biotech, Neurotech…). Search terms become LinkedIn
 *  searches for the ingestion routine; targets/applications can carry its id. */
export interface FocusArea {
  id: string
  user_id: string
  name: string
  description: string | null
  search_terms: string[]
  links: FocusAreaLink[]
  active: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

/** A classified posting the routine POSTs to /api/internship/ingest. The API
 *  ignores any priority sent and computes it from the lane/city matrix. */
export interface IngestCandidate {
  company: string
  role_title: string
  job_url?: string | null
  location?: string | null
  city_tag?: CityTag
  lane?: Lane
  role_type?: RoleType
  season?: string
  is_paid_confirmed?: boolean
  work_auth_flag?: boolean
  deadline?: string | null
  source?: string | null
  /** Focus area name, carried through from the source that found the posting. */
  focus_area?: string | null
  /** Posting date: stored on the row, orders the 50-row cap, and anything
   *  older than MAX_POSTING_AGE_DAYS is skipped. */
  posted_at?: string | null
}

export interface IngestRequest {
  run_at?: string
  first_run?: boolean
  /** Sources the fetch script couldn't read; shown in the Automation run log. */
  failed_sources?: unknown[]
  candidates: IngestCandidate[]
}

export interface IngestRun {
  id: string
  created_at: string
  run_at: string | null
  candidates: number
  inserted: number
  skipped_duplicates: number
  skipped_season: number
  skipped_stale: number
  skipped_non_us: number
  capped: boolean
  pruned_expired: number
  failed_sources: string[]
}

/** What app/api/internship/automation returns to the Automation tab. */
export interface AutomationState {
  prompt: string
  is_default: boolean
  prompt_previous: string | null
  prompt_updated_at: string | null
  default_prompt: string
  key_hint: string | null
  key_created_at: string | null
  legacy_secret_active: boolean
  runs: IngestRun[]
  /** Present only in the response to generating a key. */
  key?: string
  bootstrap_prompt?: string
}

export interface IngestResponse {
  inserted: number
  skipped_duplicates: number
  skipped_season: number
  skipped_stale: number
  skipped_non_us: number
  capped: boolean
  /** Expired scan cards deleted to keep only the newest 50. */
  pruned_expired: number
  deadline_alerts: number
}
