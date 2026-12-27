'use client'

import { useState, useEffect, useCallback } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { X, Trash2, Plus, ExternalLink, Calendar, Flag, FileText, UserRound } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import {
  updateApplication,
  deleteApplication,
  fetchActivity,
  fetchDocuments,
  createDocument,
  deleteDocument,
  createInterview,
  fetchInterviews,
  fetchTasks,
  createTask,
  updateTask,
  deleteTask,
  fetchContacts,
  updateContact,
  stageChangePatch,
  APPLIED_OR_LATER,
  logEvent,
} from '@/lib/internship/supabase'
import type {
  Application,
  ActivityEvent,
  InternshipDocument,
  Interview,
  InterviewType,
  Task,
  Contact,
  Stage,
  Lane,
  CityTag,
  RoleType,
  Priority,
  ReferralStatus,
  ResumeVersion,
  ClosedReason,
  FocusArea,
  TailorResult,
} from '@/types/internship'
import {
  STAGE_LABELS,
  LANE_LABELS,
  CITY_LABELS,
  ROLE_TYPE_LABELS,
  PRIORITY_LABELS,
  REFERRAL_LABELS,
  RESUME_VERSION_LABELS,
  INTERVIEW_TYPE_LABELS,
} from '@/types/internship'
import { formatDateTime, formatShortDate, daysUntil } from '@/lib/internship/dates'
import { easternDateStr, easternMidnight } from '@/lib/dates'
import { daysSinceScraped, isExpired } from '@/lib/internship/expiry'
import { flagLabel } from '@/lib/internship/posting-text'
import { referralAsk } from '@/lib/internship/queue'
import TailorReport, { requestTailor } from './TailorPanel'
import { CardProjectIdeas } from './ProjectIdeas'
import { Button, Field, TextInput, TextArea, Select, LaneBadge, Pill } from './ui'

export interface RelatedCard {
  app: Application
  samePosting: boolean
}

const overlayStyle = {
  position: 'fixed' as const,
  inset: 0,
  background: 'rgba(20,16,12,0.55)',
  zIndex: 100,
}

type TabKey = 'overview' | 'timeline' | 'contacts' | 'interviews' | 'documents' | 'tasks'
const TABS: { key: TabKey; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'timeline', label: 'Timeline' },
  { key: 'contacts', label: 'Contacts' },
  { key: 'interviews', label: 'Interviews' },
  { key: 'documents', label: 'Documents' },
  { key: 'tasks', label: 'Tasks' },
]

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase mb-3"
      style={{ color: 'var(--iven-accent)' }}
    >
      {children}
    </div>
  )
}

export default function ApplicationDetail({
  application,
  open,
  onOpenChange,
  onChange,
  onDeleted,
  focusAreas,
  expiryDays,
  related,
  onOpenRelated,
  warm,
  onMerge,
}: {
  application: Application | null
  focusAreas: FocusArea[]
  expiryDays: number
  open: boolean
  onOpenChange: (o: boolean) => void
  onChange: (app: Application) => void
  onDeleted: (id: string) => void
  related: RelatedCard[]
  onOpenRelated: (app: Application) => void
  warm: Contact[]
  /** Merges into the card by id: a resume can finish after its card was edited or closed. */
  onMerge: (id: string, patch: Partial<Application>) => void
}) {
  const [tab, setTab] = useState<TabKey>('overview')
  const [local, setLocal] = useState<Application | null>(application)

  useEffect(() => {
    setLocal(application)
    setTab('overview')
  }, [application])

  const supabase = createClient()

  const patch = useCallback(
    async (p: Partial<Application>) => {
      if (!local) return
      const next = { ...local, ...p }
      setLocal(next)
      onChange(next)
      await updateApplication(supabase, local.id, p)
    },
    [local, onChange, supabase]
  )

  if (!local) return null

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay style={overlayStyle} />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[101] rounded-2xl w-[min(720px,94vw)] max-h-[92vh] flex flex-col overflow-hidden"
          style={{
            background: 'var(--iven-surface)',
            border: '1px solid var(--iven-border)',
            boxShadow: '0 24px 60px rgba(20,16,12,0.4)',
          }}
        >
          {/* Header */}
          <div
            className="p-6 pb-4 flex items-start justify-between gap-4"
            style={{ borderBottom: '1px solid var(--iven-grid)' }}
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <LaneBadge lane={local.lane} />
                {local.deadline && (
                  <Pill color={daysUntil(local.deadline) <= 7 ? '#A8743B' : 'var(--iven-muted)'}>
                    <Calendar size={9} className="inline mr-1" />
                    {daysUntil(local.deadline)}d
                  </Pill>
                )}
                {local.posted_at && <Pill>Posted {formatShortDate(local.posted_at)}</Pill>}
                {local.scraped_at && (
                  <Pill>
                    Scraped {formatShortDate(local.scraped_at)} · {daysSinceScraped(local)}d ago
                  </Pill>
                )}
                {isExpired(local, expiryDays) && <Pill color="#A8743B">Expired</Pill>}
              </div>
              <Dialog.Title
                className="font-bold text-[24px] leading-tight"
                style={{ color: 'var(--iven-text)' }}
              >
                {local.company}
              </Dialog.Title>
              <div className="text-[14px]" style={{ color: 'var(--iven-muted)' }}>
                {local.role_title}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {local.job_url && (
                <a
                  href={local.job_url}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: 'var(--iven-muted)' }}
                  title="Open job posting"
                >
                  <ExternalLink size={18} />
                </a>
              )}
              <Dialog.Close asChild>
                <button aria-label="Close" style={{ color: 'var(--iven-muted)' }}>
                  <X size={20} />
                </button>
              </Dialog.Close>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 px-6 pt-3" style={{ borderBottom: '1px solid var(--iven-grid)' }}>
            {TABS.map(t => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className="tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase px-3 py-2 transition-colors"
                style={{
                  color: tab === t.key ? 'var(--iven-text)' : 'var(--iven-muted)',
                  borderBottom: `2px solid ${tab === t.key ? 'var(--iven-accent)' : 'transparent'}`,
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Body. Keyed by card: inputs are uncontrolled, so opening a related card must remount them. */}
          <div key={local.id} className="p-6 overflow-y-auto flex-1">
            {tab === 'overview' && (
              <OverviewTab
                app={local}
                focusAreas={focusAreas}
                patch={patch}
                onDeleted={onDeleted}
                onClose={() => onOpenChange(false)}
                related={related}
                onOpenRelated={onOpenRelated}
                warm={warm}
                onTailored={result =>
                  onMerge(local.id, {
                    resume_version: 'tailored',
                    notes: result.notes,
                    eligibility_flags: result.eligibility_flags,
                    eligibility_checked_at: result.eligibility_checked_at,
                  })
                }
              />
            )}
            {tab === 'timeline' && <TimelineTab applicationId={local.id} />}
            {tab === 'contacts' && <ContactsTab application={local} />}
            {tab === 'interviews' && <InterviewsTab application={local} />}
            {tab === 'documents' && <DocumentsTab applicationId={local.id} />}
            {tab === 'tasks' && <TasksTab applicationId={local.id} />}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

// ── Overview ────────────────────────────────────────────────────────────────
function OverviewTab({
  app,
  focusAreas,
  patch,
  onDeleted,
  onClose,
  related,
  onOpenRelated,
  warm,
  onTailored,
}: {
  app: Application
  focusAreas: FocusArea[]
  patch: (p: Partial<Application>) => Promise<void>
  onDeleted: (id: string) => void
  onClose: () => void
  related: RelatedCard[]
  onOpenRelated: (app: Application) => void
  warm: Contact[]
  onTailored: (result: TailorResult) => void
}) {
  const supabase = createClient()
  const [tailoring, setTailoring] = useState(false)
  const [tailored, setTailored] = useState<TailorResult | null>(null)
  const [tailorError, setTailorError] = useState('')
  const [ideasVersion, setIdeasVersion] = useState(0)
  const [ask, setAsk] = useState<string | null>(null)
  const [askCopied, setAskCopied] = useState(false)
  const [notesVersion, setNotesVersion] = useState(0)

  async function handleDelete() {
    if (!confirm(`Delete ${app.company} — ${app.role_title}? This cannot be undone.`)) return
    await deleteApplication(supabase, app.id)
    onDeleted(app.id)
    onClose()
  }

  async function tailor() {
    setTailoring(true)
    setTailorError('')
    try {
      const result = await requestTailor(app.id)
      setTailored(result)
      onTailored(result)
      setNotesVersion(v => v + 1) // remount TextArea so the new notes show
      setIdeasVersion(v => v + 1)
    } catch (e) {
      setTailorError(e instanceof Error ? e.message : 'The resume failed. Try again.')
    } finally {
      setTailoring(false)
    }
  }

  function toDatetimeLocal(iso: string | null): string {
    if (!iso) return ''
    const d = new Date(iso)
    const off = d.getTimezoneOffset()
    return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16)
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={tailor} disabled={tailoring}>
          <span className="flex items-center gap-1.5">
            <FileText size={12} /> {tailoring ? 'Tailoring…' : app.resume_version === 'tailored' ? 'Tailor again' : 'Tailor'}
          </span>
        </Button>
        {app.job_url && (
          <a href={app.job_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] underline underline-offset-2" style={{ color: 'var(--iven-text)' }}>
            Open the application <ExternalLink size={12} />
          </a>
        )}
        <span role="status" className="basis-full text-[13px]" style={{ color: 'var(--iven-muted)' }}>
          {tailoring
            ? 'Reading the posting and writing your resume. This takes a minute or two; keep this card open.'
            : !tailored && 'Reads the posting, fills in Notes and saves a one-page PDF to OneDrive.'}
        </span>
      </div>
      {tailorError && <p role="alert" className="text-[13px]" style={{ color: '#A8743B' }}>{tailorError}</p>}
      {tailored && <TailorReport result={tailored} />}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Company">
          <TextInput defaultValue={app.company} onBlur={e => patch({ company: e.target.value })} />
        </Field>
        <Field label="Role">
          <TextInput defaultValue={app.role_title} onBlur={e => patch({ role_title: e.target.value })} />
        </Field>
        <Field label="Stage">
          <Select
            value={app.stage}
            onChange={async v => {
              const toStage = v as Stage
              if (toStage === app.stage) return
              // Same condition that fires the apply celebration on the page:
              // close so the board and the animation are what's on screen.
              const becameApplication = app.stage === 'wishlist' && APPLIED_OR_LATER.includes(toStage)
              const saved = patch(stageChangePatch(app, toStage))
              if (becameApplication) onClose()
              await saved
              await logEvent(supabase, {
                application_id: app.id,
                event_type: 'stage_change',
                description: `Moved from ${app.stage} to ${toStage}`,
              })
            }}
            options={Object.entries(STAGE_LABELS).map(([value, label]) => ({ value, label }))}
          />
        </Field>
        <Field label="Priority">
          <Select
            value={app.priority}
            onChange={v => patch({ priority: v as Priority })}
            options={Object.entries(PRIORITY_LABELS).map(([value, label]) => ({ value, label }))}
          />
        </Field>
        <Field label="Lane">
          <Select
            value={app.lane}
            onChange={v => patch({ lane: v as Lane })}
            options={Object.entries(LANE_LABELS).map(([value, label]) => ({ value, label }))}
          />
        </Field>
        <Field label="City">
          <Select
            value={app.city_tag}
            onChange={v => patch({ city_tag: v as CityTag })}
            options={Object.entries(CITY_LABELS).map(([value, label]) => ({ value, label }))}
          />
        </Field>
        <Field label="Role Type">
          <Select
            value={app.role_type}
            onChange={v => patch({ role_type: v as RoleType })}
            options={Object.entries(ROLE_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
          />
        </Field>
        <Field label="Referral Status">
          <Select
            value={app.referral_status}
            onChange={v => patch({ referral_status: v as ReferralStatus })}
            options={Object.entries(REFERRAL_LABELS).map(([value, label]) => ({ value, label }))}
          />
        </Field>
        <Field label="Resume Sent">
          <Select
            value={app.resume_version ?? ''}
            onChange={v => patch({ resume_version: (v || null) as ResumeVersion | null })}
            options={[
              { value: '', label: 'Not set' },
              ...Object.entries(RESUME_VERSION_LABELS).map(([value, label]) => ({ value, label })),
            ]}
          />
        </Field>
        <Field label="Location">
          <TextInput defaultValue={app.location ?? ''} onBlur={e => patch({ location: e.target.value || null })} />
        </Field>
        <Field label="Job URL">
          <TextInput defaultValue={app.job_url ?? ''} onBlur={e => patch({ job_url: e.target.value || null })} />
        </Field>
        <Field label="Deadline">
          <TextInput
            type="datetime-local"
            defaultValue={toDatetimeLocal(app.deadline)}
            onBlur={e => patch({ deadline: e.target.value ? new Date(e.target.value).toISOString() : null })}
          />
        </Field>
        {focusAreas.length > 0 && (
          <Field label="Focus Area">
            <Select
              value={app.focus_area_id ?? ''}
              onChange={v => patch({ focus_area_id: v || null })}
              options={[{ value: '', label: 'None' }, ...focusAreas.map(f => ({ value: f.id, label: f.name }))]}
            />
          </Field>
        )}
        <Field label="Applied On">
          <TextInput
            key={app.applied_at ?? 'none'}
            type="date"
            defaultValue={app.applied_at ? easternDateStr(new Date(app.applied_at)) : ''}
            onBlur={e => {
              const v = e.target.value
              const current = app.applied_at ? easternDateStr(new Date(app.applied_at)) : ''
              if (v === current) return
              patch({ applied_at: v ? easternMidnight(v).toISOString() : null })
            }}
          />
        </Field>
        {app.stage === 'closed' && (
          <Field label="Closed Reason">
            <Select
              value={app.closed_reason ?? 'rejected'}
              onChange={v => patch({ closed_reason: v as ClosedReason })}
              options={[
                { value: 'rejected', label: 'Rejected' },
                { value: 'withdrawn', label: 'Withdrawn' },
                { value: 'ghosted', label: 'Ghosted' },
                { value: 'accepted_other', label: 'Accepted Other' },
              ]}
            />
          </Field>
        )}
      </div>

      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={app.is_paid_confirmed}
          onChange={e => patch({ is_paid_confirmed: e.target.checked })}
        />
        <span className="text-[13px] flex items-center gap-1.5" style={{ color: 'var(--iven-text)' }}>
          {!app.is_paid_confirmed && <Flag size={13} style={{ color: '#A8743B' }} />}
          Paid position confirmed
        </span>
      </label>

      {(warm.length > 0 || app.eligibility_flags.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 text-[13px]" style={{ color: 'var(--iven-text)' }}>
          {warm.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <UserRound size={13} />
              {app.referral_status === 'secured' ? 'Referral from' : 'You know'} {warm.map(c => c.name).join(', ')} here
              {app.stage === 'wishlist' && app.referral_status !== 'secured' && '. Ask before you apply.'}
            </span>
          )}
          {warm.length > 0 && app.referral_status !== 'secured' && (
            <Button variant="ghost" onClick={() => setAsk(a => (a === null ? referralAsk(app, warm[0]) : null))}>
              Draft referral ask
            </Button>
          )}
          {app.eligibility_flags.map(f => <Pill key={f} color="#A8743B">{flagLabel(f)}</Pill>)}
        </div>
      )}
      {ask !== null && (
        <div className="flex flex-col gap-2">
          <TextArea aria-label="Referral message" value={ask} onChange={e => setAsk(e.target.value)} style={{ minHeight: 110 }} />
          <div className="flex items-center gap-3">
            <Button
              onClick={async () => {
                await navigator.clipboard.writeText(ask)
                setAskCopied(true)
                if (app.referral_status === 'none') await patch({ referral_status: 'seeking' })
              }}
            >
              {askCopied ? 'Copied' : 'Copy message'}
            </Button>
            <span className="text-[12px]" style={{ color: 'var(--iven-muted)' }}>
              You send it yourself. Copying marks the referral as Seeking.
            </span>
          </div>
        </div>
      )}

      {related.length > 0 && <DuplicatesList related={related} onOpen={onOpenRelated} />}

      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between">
          <span
            className="tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase"
            style={{ color: 'var(--iven-muted)' }}
          >
            Notes
          </span>
        </div>
        <TextArea
          key={notesVersion}
          defaultValue={app.notes ?? ''}
          onBlur={e => patch({ notes: e.target.value || null })}
          style={{ minHeight: 120 }}
        />
      </div>

      <CardProjectIdeas applicationId={app.id} reloadKey={ideasVersion} />

      <div className="flex justify-end pt-2" style={{ borderTop: '1px solid var(--iven-grid)' }}>
        <Button variant="danger" onClick={handleDelete}>
          <span className="flex items-center gap-1.5">
            <Trash2 size={12} /> Delete
          </span>
        </Button>
      </div>
    </div>
  )
}

const RELATED_SHOWN = 8

function DuplicatesList({ related, onOpen }: { related: RelatedCard[]; onOpen: (app: Application) => void }) {
  const shown = related.slice(0, RELATED_SHOWN)
  return (
    <div>
      <SectionLabel>Duplicates</SectionLabel>
      <div className="flex flex-col rounded-lg overflow-hidden" style={{ border: '1px solid var(--iven-grid)' }}>
        {shown.map(({ app, samePosting }) => (
          <button
            key={app.id}
            type="button"
            onClick={() => onOpen(app)}
            className="flex items-center gap-3 px-3 py-2 text-left transition-colors"
            style={{ borderBottom: '1px solid var(--iven-grid)', background: 'var(--iven-bg)' }}
            title="Open this card"
          >
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-medium truncate" style={{ color: 'var(--iven-text)' }}>
                {app.company}
                <span style={{ color: 'var(--iven-muted)' }}> · {app.role_title}</span>
              </div>
              {app.location && (
                <div className="text-[11px] truncate" style={{ color: 'var(--iven-muted)' }}>
                  {app.location}
                </div>
              )}
            </div>
            <Pill color={APPLIED_OR_LATER.includes(app.stage) ? '#7C8C5A' : 'var(--iven-muted)'}>{STAGE_LABELS[app.stage]}</Pill>
            <Pill color={samePosting ? '#A8743B' : 'var(--iven-muted)'}>{samePosting ? 'Same posting' : 'Other location'}</Pill>
          </button>
        ))}
      </div>
      {related.length > RELATED_SHOWN && (
        <div className="tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase mt-1.5" style={{ color: 'var(--iven-muted)' }}>
          +{related.length - RELATED_SHOWN} more
        </div>
      )}
    </div>
  )
}

// ── Timeline ────────────────────────────────────────────────────────────────
function TimelineTab({ applicationId }: { applicationId: string }) {
  const [events, setEvents] = useState<ActivityEvent[]>([])
  useEffect(() => {
    const supabase = createClient()
    fetchActivity(supabase, applicationId).then(setEvents)
  }, [applicationId])

  if (events.length === 0) {
    return <Empty>No activity yet.</Empty>
  }

  return (
    <div className="flex flex-col gap-0">
      {events.map((e, i) => (
        <div key={e.id} className="flex gap-3">
          <div className="flex flex-col items-center">
            <div className="rounded-full" style={{ width: 9, height: 9, background: 'var(--iven-accent)', marginTop: 4 }} />
            {i < events.length - 1 && <div style={{ width: 1, flex: 1, background: 'var(--iven-grid)' }} />}
          </div>
          <div className="pb-4 flex-1">
            <div className="text-[13px]" style={{ color: 'var(--iven-text)' }}>
              {e.description}
            </div>
            <div className="tabular-nums text-[11px] mt-0.5" style={{ color: 'var(--iven-muted)' }}>
              {formatDateTime(e.created_at)}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Contacts ────────────────────────────────────────────────────────────────
function ContactsTab({ application }: { application: Application }) {
  const [contacts, setContacts] = useState<Contact[]>([])
  const supabase = createClient()

  const load = useCallback(() => {
    fetchContacts(supabase).then(all =>
      setContacts(all.filter(c => c.linked_application_id === application.id))
    )
  }, [application.id, supabase])

  useEffect(load, [load])

  const [linkOpen, setLinkOpen] = useState(false)
  const [allContacts, setAllContacts] = useState<Contact[]>([])

  async function openLink() {
    const all = await fetchContacts(supabase)
    setAllContacts(all.filter(c => c.linked_application_id !== application.id))
    setLinkOpen(true)
  }

  async function link(id: string) {
    await updateContact(supabase, id, { linked_application_id: application.id })
    setLinkOpen(false)
    load()
  }

  async function unlink(id: string) {
    await updateContact(supabase, id, { linked_application_id: null })
    load()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-between items-center">
        <SectionLabel>Linked Contacts</SectionLabel>
        <Button variant="ghost" onClick={openLink}>
          <span className="flex items-center gap-1.5"><Plus size={12} /> Link</span>
        </Button>
      </div>
      {contacts.length === 0 && <Empty>No linked contacts.</Empty>}
      {contacts.map(c => (
        <Row key={c.id}>
          <div className="flex-1">
            <div className="text-[13px] font-medium" style={{ color: 'var(--iven-text)' }}>{c.name}</div>
            <div className="text-[11px]" style={{ color: 'var(--iven-muted)' }}>
              {[c.role_title, c.company].filter(Boolean).join(' · ')}
            </div>
          </div>
          <button onClick={() => unlink(c.id)} style={{ color: 'var(--iven-muted)' }} title="Unlink">
            <X size={15} />
          </button>
        </Row>
      ))}

      {linkOpen && (
        <div className="rounded-lg p-3 flex flex-col gap-2" style={{ border: '1px solid var(--iven-border)' }}>
          {allContacts.length === 0 ? (
            <Empty>No other contacts to link.</Empty>
          ) : (
            allContacts.map(c => (
              <button
                key={c.id}
                onClick={() => link(c.id)}
                className="text-left text-[13px] px-2 py-1.5 rounded"
                style={{ color: 'var(--iven-text)' }}
              >
                {c.name} <span style={{ color: 'var(--iven-muted)' }}>{c.company}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}

// ── Interviews ──────────────────────────────────────────────────────────────
function InterviewsTab({ application }: { application: Application }) {
  const [interviews, setInterviews] = useState<Interview[]>([])
  const [adding, setAdding] = useState(false)
  const [type, setType] = useState<InterviewType>('phone')
  const [when, setWhen] = useState('')
  const [prep, setPrep] = useState('')
  const supabase = createClient()

  const load = useCallback(() => {
    fetchInterviews(supabase).then(all =>
      setInterviews(all.filter(i => i.application_id === application.id))
    )
  }, [application.id, supabase])

  useEffect(load, [load])

  async function add() {
    if (!when) return
    await createInterview(supabase, {
      application_id: application.id,
      type,
      scheduled_at: new Date(when).toISOString(),
      prep_notes: prep || null,
    })
    setAdding(false)
    setWhen('')
    setPrep('')
    load()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-between items-center">
        <SectionLabel>Interviews</SectionLabel>
        <Button variant="ghost" onClick={() => setAdding(a => !a)}>
          <span className="flex items-center gap-1.5"><Plus size={12} /> Schedule</span>
        </Button>
      </div>

      {adding && (
        <div className="rounded-lg p-3 flex flex-col gap-2" style={{ border: '1px solid var(--iven-border)' }}>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Type">
              <Select
                value={type}
                onChange={v => setType(v as InterviewType)}
                options={Object.entries(INTERVIEW_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
              />
            </Field>
            <Field label="When">
              <TextInput type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} />
            </Field>
          </div>
          <Field label="Prep notes">
            <TextArea value={prep} onChange={e => setPrep(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
            <Button onClick={add} disabled={!when}>Add</Button>
          </div>
        </div>
      )}

      {interviews.length === 0 && !adding && <Empty>No interviews scheduled.</Empty>}
      {interviews.map(iv => (
        <Row key={iv.id}>
          <div className="flex-1">
            <div className="text-[13px] font-medium" style={{ color: 'var(--iven-text)' }}>
              {INTERVIEW_TYPE_LABELS[iv.type]}
            </div>
            <div className="text-[11px]" style={{ color: 'var(--iven-muted)' }}>
              {formatDateTime(iv.scheduled_at)}
            </div>
          </div>
        </Row>
      ))}
    </div>
  )
}

// ── Documents ───────────────────────────────────────────────────────────────
function DocumentsTab({ applicationId }: { applicationId: string }) {
  const [docs, setDocs] = useState<InternshipDocument[]>([])
  const [adding, setAdding] = useState(false)
  const [label, setLabel] = useState('')
  const [externalUrl, setExternalUrl] = useState('')
  const [type, setType] = useState<InternshipDocument['type']>('resume')
  const [uploading, setUploading] = useState(false)
  const supabase = createClient()

  const load = useCallback(() => {
    fetchDocuments(supabase, applicationId).then(setDocs)
  }, [applicationId, supabase])

  useEffect(load, [load])

  async function addLink() {
    if (!label.trim() || !externalUrl.trim()) return
    await createDocument(supabase, {
      application_id: applicationId,
      label: label.trim(),
      external_url: externalUrl.trim(),
      type,
    })
    setLabel('')
    setExternalUrl('')
    setAdding(false)
    load()
  }

  async function uploadFile(file: File) {
    setUploading(true)
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (!session) return
      const path = `${session.user.id}/${applicationId}/${Date.now()}-${file.name}`
      const { error } = await supabase.storage.from('internship-docs').upload(path, file)
      if (error) {
        alert('Upload failed: ' + error.message)
        return
      }
      await createDocument(supabase, {
        application_id: applicationId,
        label: file.name,
        file_url: path,
        type,
      })
      load()
    } finally {
      setUploading(false)
    }
  }

  async function openDoc(doc: InternshipDocument) {
    if (doc.external_url) {
      window.open(doc.external_url, '_blank')
      return
    }
    if (doc.file_url) {
      const { data } = await supabase.storage
        .from('internship-docs')
        .createSignedUrl(doc.file_url, 60)
      if (data?.signedUrl) window.open(data.signedUrl, '_blank')
    }
  }

  async function remove(doc: InternshipDocument) {
    if (doc.file_url) {
      await supabase.storage.from('internship-docs').remove([doc.file_url])
    }
    await deleteDocument(supabase, doc.id)
    load()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-between items-center">
        <SectionLabel>Documents</SectionLabel>
        <div className="flex gap-2">
          <label>
            <input
              type="file"
              className="hidden"
              onChange={e => e.target.files?.[0] && uploadFile(e.target.files[0])}
            />
            <span
              className="tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase rounded-lg px-3.5 py-2 cursor-pointer inline-block"
              style={{ border: '1px solid var(--iven-border)', color: 'var(--iven-text)' }}
            >
              {uploading ? 'Uploading…' : 'Upload'}
            </span>
          </label>
          <Button variant="ghost" onClick={() => setAdding(a => !a)}>
            <span className="flex items-center gap-1.5"><Plus size={12} /> Link</span>
          </Button>
        </div>
      </div>

      {adding && (
        <div className="rounded-lg p-3 flex flex-col gap-2" style={{ border: '1px solid var(--iven-border)' }}>
          <Field label="Label">
            <TextInput value={label} onChange={e => setLabel(e.target.value)} />
          </Field>
          <Field label="External URL">
            <TextInput value={externalUrl} onChange={e => setExternalUrl(e.target.value)} placeholder="https://…" />
          </Field>
          <Field label="Type">
            <Select
              value={type}
              onChange={v => setType(v as InternshipDocument['type'])}
              options={[
                { value: 'resume', label: 'Resume' },
                { value: 'cover_letter', label: 'Cover Letter' },
                { value: 'other', label: 'Other' },
              ]}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
            <Button onClick={addLink} disabled={!label.trim() || !externalUrl.trim()}>Add</Button>
          </div>
        </div>
      )}

      {docs.length === 0 && !adding && <Empty>No documents.</Empty>}
      {docs.map(d => (
        <Row key={d.id}>
          <button onClick={() => openDoc(d)} className="flex-1 text-left flex items-center gap-2" style={{ color: 'var(--iven-text)' }}>
            <Pill>{d.type === 'cover_letter' ? 'Cover' : d.type === 'resume' ? 'Resume' : 'Doc'}</Pill>
            <span className="text-[13px]">{d.label}</span>
            {d.file_url?.includes('/tailored/') && (
              <span className="text-[12px]" style={{ color: 'var(--iven-muted)' }}>
                {d.synced_at ? 'In OneDrive' : 'On its way to OneDrive'}
              </span>
            )}
            <ExternalLink size={12} style={{ color: 'var(--iven-muted)' }} />
          </button>
          <button onClick={() => remove(d)} style={{ color: 'var(--iven-muted)' }} title="Delete">
            <Trash2 size={14} />
          </button>
        </Row>
      ))}
    </div>
  )
}

// ── Tasks ───────────────────────────────────────────────────────────────────
function TasksTab({ applicationId }: { applicationId: string }) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [title, setTitle] = useState('')
  const [due, setDue] = useState('')
  const supabase = createClient()

  const load = useCallback(() => {
    fetchTasks(supabase).then(all => setTasks(all.filter(t => t.application_id === applicationId)))
  }, [applicationId, supabase])

  useEffect(load, [load])

  async function add() {
    if (!title.trim()) return
    await createTask(supabase, {
      title: title.trim(),
      application_id: applicationId,
      due_date: due ? new Date(due).toISOString() : null,
    })
    setTitle('')
    setDue('')
    load()
  }

  async function toggle(t: Task) {
    await updateTask(supabase, t.id, { done: !t.done })
    load()
  }

  async function remove(id: string) {
    await deleteTask(supabase, id)
    load()
  }

  return (
    <div className="flex flex-col gap-3">
      <SectionLabel>Tasks</SectionLabel>
      <div className="flex gap-2">
        <TextInput value={title} onChange={e => setTitle(e.target.value)} placeholder="New task…" onKeyDown={e => e.key === 'Enter' && add()} />
        <TextInput type="date" value={due} onChange={e => setDue(e.target.value)} style={{ width: 150 }} />
        <Button onClick={add} disabled={!title.trim()}>Add</Button>
      </div>
      {tasks.length === 0 && <Empty>No tasks.</Empty>}
      {tasks.map(t => (
        <Row key={t.id}>
          <input type="checkbox" checked={t.done} onChange={() => toggle(t)} />
          <div className="flex-1">
            <span
              className="text-[13px]"
              style={{
                color: t.done ? 'var(--iven-muted)' : 'var(--iven-text)',
                textDecoration: t.done ? 'line-through' : 'none',
              }}
            >
              {t.title}
            </span>
            {t.due_date && (
              <span className="text-[11px] ml-2" style={{ color: 'var(--iven-muted)' }}>
                {formatShortDate(t.due_date)}
              </span>
            )}
          </div>
          <button onClick={() => remove(t.id)} style={{ color: 'var(--iven-muted)' }}>
            <Trash2 size={14} />
          </button>
        </Row>
      ))}
    </div>
  )
}

// ── Small shared pieces ─────────────────────────────────────────────────────
function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[13px] py-4 text-center" style={{ color: 'var(--iven-muted)' }}>
      {children}
    </div>
  )
}

function Row({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="flex items-center gap-3 rounded-lg px-3 py-2.5"
      style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-grid)' }}
    >
      {children}
    </div>
  )
}
