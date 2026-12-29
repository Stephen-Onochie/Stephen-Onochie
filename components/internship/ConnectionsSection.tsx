'use client'

import { useState } from 'react'
import { ExternalLink, Plus, Search } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { createContact } from '@/lib/internship/supabase'
import type { Application, Contact } from '@/types/internship'
import {
  LINKEDIN_NOTE_LIMIT,
  NAME_BLANK,
  NOTE_MAX,
  introNote,
  isStranger,
  linkedinPeopleSearch,
  linkedinProfile,
  referralNote,
} from '@/lib/internship/connect'
import { Button, Field, TextArea, TextInput } from './ui'

const WARN = '#A8743B'

/** Who the open draft is for: a contact's id, or someone he hasn't saved. */
const NEW_PERSON = 'new'

function OpenLink({ href, icon, children }: { href: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[11px] font-semibold tracking-[0.04em] uppercase"
      style={{ border: '1px solid var(--iven-border)', color: 'var(--iven-text)' }}
    >
      {icon} {children}
    </a>
  )
}

export default function ConnectionsSection({
  app,
  people,
  onSeeking,
  onContactSaved,
}: {
  app: Application
  people: Contact[]
  onSeeking: () => Promise<void>
  onContactSaved: (c: Contact) => void
}) {
  const [draft, setDraft] = useState<{ to: string; text: string } | null>(null)
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null)
  const [adding, setAdding] = useState(false)

  function toggleDraft(to: string, text: string) {
    setCopied(null)
    setDraft(d => (d?.to === to ? null : { to, text }))
  }

  async function copy(person: Contact | null, profile: string | null) {
    if (!draft) return
    try {
      await navigator.clipboard.writeText(draft.text)
    } catch {
      setCopied('failed')
      return
    }
    setCopied('yes')
    if (profile) window.open(profile, '_blank', 'noopener,noreferrer')
    if (person && !isStranger(person) && app.referral_status === 'none') await onSeeking()
  }

  const editor = (person: Contact | null) => {
    if (!draft) return null
    const profile = person && linkedinProfile(person.linkedin_url)
    const length = draft.text.length
    return (
      <div className="flex flex-col gap-2">
        <TextArea
          aria-label="Connection note"
          value={draft.text}
          onChange={e => {
            setCopied(null)
            setDraft({ ...draft, text: e.target.value })
          }}
          style={{ minHeight: 110 }}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => copy(person, profile)}>
            {copied === 'yes' ? 'Copied' : profile ? 'Copy & open LinkedIn' : 'Copy note'}
          </Button>
          <span
            className="text-[12px] tabular-nums"
            style={{ color: length > NOTE_MAX ? WARN : 'var(--iven-soft)', fontWeight: length > NOTE_MAX ? 600 : 400 }}
          >
            {length} / {NOTE_MAX}
            {length > LINKEDIN_NOTE_LIMIT ? `. LinkedIn stops at ${LINKEDIN_NOTE_LIMIT}.` : length > NOTE_MAX ? '. Getting close to the limit.' : ''}
          </span>
          <span role="status" className="text-[12px]" style={{ color: copied === 'failed' ? WARN : 'var(--iven-soft)' }}>
            {copied === 'failed'
              ? "Couldn't copy. Select the text and copy it yourself."
              : draft.text.includes(NAME_BLANK)
                ? 'Swap in their first name before you send it.'
                : 'You paste and send it yourself.'}
          </span>
        </div>
      </div>
    )
  }

  return (
    <section aria-label="Referrals and connections" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[11px] font-semibold tracking-[0.06em] uppercase" style={{ color: 'var(--iven-muted)' }}>
          Referrals &amp; Connections
        </h3>
        <button
          type="button"
          onClick={() => setAdding(a => !a)}
          aria-expanded={adding}
          className="inline-flex items-center gap-1 py-1 text-[12px] font-semibold"
          style={{ color: 'var(--iven-text)' }}
        >
          <Plus size={12} /> Add contact
        </button>
      </div>

      <div className="rounded-lg" style={{ border: '1px solid var(--iven-border)', background: 'var(--iven-bg)' }}>
        {adding && (
          <div className="p-3" style={{ borderBottom: '1px solid var(--iven-hair)' }}>
            <AddContact
              app={app}
              onCancel={() => setAdding(false)}
              onSaved={c => {
                onContactSaved(c)
                setAdding(false)
                setCopied(null)
                setDraft({ to: c.id, text: introNote(app, c) })
              }}
            />
          </div>
        )}

        {people.map(p => {
          const profile = linkedinProfile(p.linkedin_url)
          return (
            <div key={p.id} className="p-3 flex flex-col gap-3" style={{ borderBottom: '1px solid var(--iven-hair)' }}>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex-1 min-w-[180px]">
                  <div className="text-[13px] font-semibold" style={{ color: 'var(--iven-text)' }}>{p.name}</div>
                  <div className="text-[12px]" style={{ color: 'var(--iven-soft)' }}>
                    {[p.role_title, p.company].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {profile ? (
                  <OpenLink href={profile} icon={<ExternalLink size={12} />}>View on LinkedIn</OpenLink>
                ) : (
                  <OpenLink href={linkedinPeopleSearch(p.name.replace(/\(.*?\)/g, '').trim(), p.company ?? '')} icon={<Search size={12} />}>
                    Find on LinkedIn
                  </OpenLink>
                )}
                <Button variant="ghost" onClick={() => toggleDraft(p.id, isStranger(p) ? introNote(app, p) : referralNote(app, p))}>
                  Draft note
                </Button>
              </div>
              {draft?.to === p.id && editor(p)}
            </div>
          )
        })}

        <div className="p-3 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex-1 min-w-[180px] text-[13px]" style={{ color: 'var(--iven-soft)' }}>
              {people.length === 0 ? `No one saved at ${app.company} yet.` : 'Someone else there'}
            </span>
            <OpenLink href={linkedinPeopleSearch('Purdue', app.company)} icon={<Search size={12} />}>Find Purdue alumni</OpenLink>
            <OpenLink href={linkedinPeopleSearch('recruiter', app.company)} icon={<Search size={12} />}>Find recruiters</OpenLink>
            <Button variant="ghost" onClick={() => toggleDraft(NEW_PERSON, introNote(app))}>Draft note</Button>
          </div>
          {draft?.to === NEW_PERSON && editor(null)}
        </div>
      </div>
    </section>
  )
}

function AddContact({ app, onSaved, onCancel }: { app: Application; onSaved: (c: Contact) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    if (url.trim() && !linkedinProfile(url)) {
      setError("That isn't a LinkedIn address.")
      return
    }
    setSaving(true)
    setError(null)
    try {
      onSaved(
        await createContact(createClient(), {
          name: name.trim(),
          company: app.company,
          role_title: title.trim() || null,
          linkedin_url: linkedinProfile(url),
          source: 'cold',
          pipeline_state: 'contacted',
          linked_application_id: app.id,
        })
      )
    } catch {
      setError("Couldn't save. Try again.")
      setSaving(false)
    }
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={e => {
        e.preventDefault()
        if (name.trim() && !saving) save()
      }}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Name"><TextInput autoFocus value={name} onChange={e => setName(e.target.value)} /></Field>
        <Field label="Title"><TextInput value={title} onChange={e => setTitle(e.target.value)} /></Field>
      </div>
      <Field label="LinkedIn URL">
        <TextInput value={url} onChange={e => setUrl(e.target.value)} placeholder="https://linkedin.com/in/…" />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={saving || !name.trim()}>{saving ? 'Saving…' : `Save at ${app.company}`}</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        {error && <span role="alert" className="text-[12px]" style={{ color: WARN }}>{error}</span>}
      </div>
    </form>
  )
}
