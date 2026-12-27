'use client'

import { useMemo, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { applyResponse, dismissResponse, undoResponse } from '@/lib/internship/supabase'
import { formatShortDate } from '@/lib/internship/dates'
import { normCompany } from '@/lib/internship/ingest'
import type { Application, EmailResponse, ResponseKind } from '@/types/internship'
import { STAGE_LABELS } from '@/types/internship'
import { Button, Pill, Select } from './ui'

const KIND: Record<ResponseKind, { label: string; color: string; action: string }> = {
  confirmation: { label: 'Received', color: 'var(--iven-muted)', action: 'Mark applied' },
  rejection: { label: 'Rejection', color: '#A8743B', action: 'Mark rejected' },
  assessment: { label: 'Assessment', color: '#5A7C8C', action: 'Move to OA' },
  interview: { label: 'Interview', color: '#7C8C5A', action: 'Move to Interview' },
  offer: { label: 'Offer', color: '#7C8C5A', action: 'Move to Offer' },
  other: { label: 'Other', color: 'var(--iven-muted)', action: 'Link to card' },
}

export default function ResponsesView({
  responses,
  applications,
  onReload,
  onOpenApp,
}: {
  responses: EmailResponse[]
  applications: Application[]
  onReload: () => Promise<void>
  onOpenApp: (a: Application) => void
}) {
  const byId = useMemo(() => new Map(applications.map(a => [a.id, a])), [applications])
  const review = responses.filter(r => r.status === 'review')
  const rest = responses.filter(r => r.status !== 'review' && r.status !== 'dismissed')

  if (!responses.length) {
    return (
      <div className="max-w-[560px]">
        <h2 className="text-[18px] font-bold mb-1" style={{ color: 'var(--iven-text)' }}>No company emails yet</h2>
        <p className="text-[14px] leading-relaxed" style={{ color: 'var(--iven-soft)' }}>
          The email scan reads your inbox twice a day and moves the matching card when a company answers. What it finds shows up
          here, with a link to the email and an Undo.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-8 max-w-[900px]">
      {review.length > 0 && (
        <section>
          <h2 className="text-[18px] font-bold" style={{ color: 'var(--iven-text)' }}>Needs you ({review.length})</h2>
          <p className="text-[13px] mb-2" style={{ color: 'var(--iven-soft)' }}>
            The scan wasn&apos;t sure which card these belong to, or the change is big enough to ask first.
          </p>
          <ul>
            {review.map(r => (
              <Row key={r.id} response={r} app={byId.get(r.application_id ?? '')} applications={applications} onReload={onReload} onOpenApp={onOpenApp} />
            ))}
          </ul>
        </section>
      )}
      <section>
        <h2 className="text-[18px] font-bold mb-2" style={{ color: 'var(--iven-text)' }}>Company emails</h2>
        {rest.length ? (
          <ul>
            {rest.map(r => (
              <Row key={r.id} response={r} app={byId.get(r.application_id ?? '')} applications={applications} onReload={onReload} onOpenApp={onOpenApp} />
            ))}
          </ul>
        ) : (
          <p className="text-[13px]" style={{ color: 'var(--iven-muted)' }}>Nothing has been matched to a card yet.</p>
        )}
      </section>
    </div>
  )
}

function Row({
  response: r,
  app,
  applications,
  onReload,
  onOpenApp,
}: {
  response: EmailResponse
  app: Application | undefined
  applications: Application[]
  onReload: () => Promise<void>
  onOpenApp: (a: Application) => void
}) {
  const options = useMemo(() => {
    if (r.status !== 'review') return []
    const company = normCompany(r.company)
    const near = (a: Application) => {
      const c = normCompany(a.company)
      return !!c && !!company && (c === company || c.startsWith(`${company} `) || company.startsWith(`${c} `))
    }
    const sent = applications.filter(a => a.stage !== 'wishlist' || near(a))
    return sent.sort((a, b) => Number(near(b)) - Number(near(a)) || a.company.localeCompare(b.company))
  }, [r, applications])
  const [choice, setChoice] = useState(app?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const kind = KIND[r.kind]

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
      await onReload()
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't save. Try again.")
    } finally {
      setBusy(false)
    }
  }

  const supabase = createClient()
  return (
    <li className="py-3 flex flex-col gap-2" style={{ borderTop: '1px solid var(--iven-hair)' }}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-semibold" style={{ color: 'var(--iven-text)' }}>{r.company}</span>
            <Pill color={kind.color}>{kind.label}</Pill>
            <span className="text-[12px] tabular-nums" style={{ color: 'var(--iven-muted)' }}>{formatShortDate(r.received_at)}</span>
          </div>
          <p className="text-[13px]" style={{ color: 'var(--iven-soft)' }}>{r.summary || r.role_title}</p>
          <div className="flex flex-wrap gap-x-4 text-[12px]" style={{ color: 'var(--iven-muted)' }}>
            {app && (
              <button onClick={() => onOpenApp(app)} className="underline underline-offset-2 text-left">
                {app.role_title}
              </button>
            )}
            {r.status === 'applied' && r.new_stage && <span>Moved to {STAGE_LABELS[r.new_stage]}</span>}
            {r.status === 'no_change' && <span>Card was already up to date</span>}
            {r.status === 'undone' && <span>Undone</span>}
            {r.email_url && (
              <a href={r.email_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">
                Open email <ExternalLink size={11} />
              </a>
            )}
          </div>
        </div>
        {r.status === 'applied' && (
          <Button variant="ghost" disabled={busy} onClick={() => run(() => undoResponse(supabase, r.id))}>Undo</Button>
        )}
      </div>
      {r.status === 'review' && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-1 basis-[240px]">
            <Select
              value={choice}
              onChange={setChoice}
              options={[
                { value: '', label: 'Pick the application' },
                ...options.map(a => ({ value: a.id, label: `${a.company}: ${a.role_title} (${STAGE_LABELS[a.stage]})` })),
              ]}
            />
          </div>
          <Button disabled={!choice || busy} onClick={() => run(() => applyResponse(supabase, r.id, choice))}>{kind.action}</Button>
          <Button variant="ghost" disabled={busy} onClick={() => run(() => dismissResponse(supabase, r.id))}>Dismiss</Button>
        </div>
      )}
      {error && <p role="alert" className="text-[12px]" style={{ color: '#A8743B' }}>{error}</p>}
    </li>
  )
}
