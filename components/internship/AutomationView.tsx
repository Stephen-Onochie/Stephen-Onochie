'use client'

import { useState, useEffect } from 'react'
import { Check, Copy, KeyRound, Loader2, RotateCcw, Undo2 } from 'lucide-react'
import type { AutomationState } from '@/types/internship'
import { formatDateTime } from '@/lib/internship/dates'
import { Button, TextArea } from './ui'

const WARN = '#A8743B'
const OK = '#7C8C5A'

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl p-5" style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-grid)' }}>
      <div className="tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase mb-4" style={{ color: 'var(--iven-accent)' }}>
        {title}
      </div>
      {children}
    </div>
  )
}

function Muted({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[13px] leading-relaxed" style={{ color: 'var(--iven-muted)' }}>
      {children}
    </p>
  )
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      variant="ghost"
      onClick={async () => {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 1800)
      }}
    >
      <span className="flex items-center gap-1.5">
        {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copied' : label}
      </span>
    </Button>
  )
}

export default function AutomationView() {
  const [state, setState] = useState<AutomationState | null>(null)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [generating, setGenerating] = useState(false)
  // Held in memory only: the server keeps a hash, so a reload loses it.
  const [fresh, setFresh] = useState<{ key: string; bootstrap: string } | null>(null)

  useEffect(() => {
    fetch('/api/internship/automation')
      .then(async res => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? 'Could not load automation settings')
        setState(data)
        setDraft(data.prompt)
      })
      .catch(e => setError(e instanceof Error ? e.message : String(e)))
  }, [])

  if (error && !state) {
    return (
      <div className="rounded-xl p-6 text-[13px]" style={{ border: `1px dashed ${WARN}`, color: WARN }}>
        {error}
      </div>
    )
  }
  if (!state) return <div className="iven-indeterminate-track" />

  const dirty = draft.trim() !== state.prompt.trim()

  async function save(prompt: string) {
    setSaving('saving')
    setError('')
    try {
      const res = await fetch('/api/internship/automation', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Save failed')
      setState(data)
      setDraft(data.prompt)
      setSaving('saved')
      setTimeout(() => setSaving('idle'), 1800)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setSaving('idle')
    }
  }

  async function generateKey() {
    const replacing = state?.key_hint
      ? 'Generate a new key? The current key stops working immediately, so the next scan fails until you paste the new prompt into the Claude routine.'
      : 'Generate a key for the Claude routine?'
    if (!confirm(replacing)) return
    setGenerating(true)
    setError('')
    try {
      const res = await fetch('/api/internship/automation', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Could not generate a key')
      setFresh({ key: data.key, bootstrap: data.bootstrap_prompt })
      setState(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="flex flex-col gap-6 max-w-[860px]">
      {error && (
        <div className="rounded-xl px-4 py-3 text-[13px]" style={{ border: `1px solid ${WARN}`, color: WARN }}>
          {error}
        </div>
      )}

      <Section title="Scraper Prompt">
        <div className="flex flex-col gap-3">
          <Muted>
            These are the instructions the Claude routine follows on every scan. It fetches them fresh each run, so a
            saved change applies from the next scan with nothing to paste into Claude.
          </Muted>
          <TextArea
            value={draft}
            onChange={e => setDraft(e.target.value)}
            spellCheck={false}
            style={{ minHeight: 420, fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12, lineHeight: 1.55 }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() => save(draft)}
              disabled={!dirty || !draft.trim() || saving === 'saving'}
              style={saving === 'saved' ? { background: OK, color: '#fff' } : undefined}
            >
              {saving === 'saving' ? (
                <span className="flex items-center gap-1.5"><Loader2 size={12} className="animate-spin" /> Saving</span>
              ) : saving === 'saved' ? (
                <span className="flex items-center gap-1.5"><Check size={13} /> Saved</span>
              ) : (
                'Save Prompt'
              )}
            </Button>
            {dirty && (
              <Button variant="ghost" onClick={() => setDraft(state.prompt)}>
                Discard Changes
              </Button>
            )}
            {state.prompt_previous && (
              <Button
                variant="ghost"
                onClick={() => setDraft(state.prompt_previous!)}
                title="Load the version from before your last save. Nothing changes until you save."
              >
                <span className="flex items-center gap-1.5"><Undo2 size={12} /> Load Previous Version</span>
              </Button>
            )}
            {draft.trim() !== state.default_prompt.trim() && (
              <Button
                variant="ghost"
                onClick={() => setDraft(state.default_prompt)}
                title="Load the built-in prompt. Nothing changes until you save."
              >
                <span className="flex items-center gap-1.5"><RotateCcw size={12} /> Load Default</span>
              </Button>
            )}
            <span className="tabular-nums text-[11px] ml-auto" style={{ color: 'var(--iven-muted)' }}>
              {dirty
                ? 'Unsaved changes'
                : state.is_default
                  ? 'Using the built-in prompt'
                  : state.prompt_updated_at
                    ? `Saved ${formatDateTime(state.prompt_updated_at)}`
                    : ''}
            </span>
          </div>
        </div>
      </Section>

      <Section title="Routine Key">
        <div className="flex flex-col gap-3">
          <Muted>
            The one thing the Claude routine still holds: a key that proves it is yours when it asks the tracker for the
            prompt and sends postings back. Only a fingerprint of the key is stored here, so it is shown once, when you
            generate it.
          </Muted>
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-2 text-[13px]" style={{ color: 'var(--iven-text)' }}>
              <KeyRound size={14} style={{ color: 'var(--iven-accent)' }} />
              {state.key_hint ? (
                <>
                  Key ending in <span className="tabular-nums">{state.key_hint}</span>
                  {state.key_created_at && (
                    <span style={{ color: 'var(--iven-muted)' }}>· created {formatDateTime(state.key_created_at)}</span>
                  )}
                </>
              ) : (
                'No key generated yet'
              )}
            </span>
            <Button variant={state.key_hint ? 'danger' : 'primary'} onClick={generateKey} disabled={generating}>
              {generating ? 'Generating…' : state.key_hint ? 'Generate New Key' : 'Generate Key'}
            </Button>
          </div>
          {!state.key_hint && state.legacy_secret_active && (
            <Muted>
              The routine is still running on the old key stored in Vercel and the old prompt pasted into Claude. Generate
              a key here and paste the prompt it gives you into the routine to switch over.
            </Muted>
          )}
          {state.key_hint && state.legacy_secret_active && !fresh && (
            <Muted>
              The old Vercel key (INGEST_SECRET) is still accepted too. Once a scan has run on the new key, remove that
              variable in Vercel to retire it.
            </Muted>
          )}
          {fresh && (
            <div
              className="rounded-xl p-4 flex flex-col gap-3"
              style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-accent)' }}
            >
              <div className="text-[13px] font-semibold" style={{ color: 'var(--iven-text)' }}>
                Copy this now. It won&apos;t be shown again.
              </div>
              <Muted>
                Paste the prompt below over the routine&apos;s existing prompt in Claude (Routines → the internship scan →
                edit). It already contains the new key.
              </Muted>
              <pre
                className="font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-all rounded-lg p-3 max-h-[260px] overflow-y-auto"
                style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-grid)', color: 'var(--iven-text)' }}
              >
                {fresh.bootstrap}
              </pre>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={fresh.bootstrap} label="Copy Routine Prompt" />
                <CopyButton text={fresh.key} label="Copy Key Only" />
                <a
                  href="https://claude.ai/code/routines"
                  target="_blank"
                  rel="noreferrer"
                  className="tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase rounded-lg px-3.5 py-2"
                  style={{ border: '1px solid var(--iven-border)', color: 'var(--iven-text)' }}
                >
                  Open Claude Routines
                </a>
              </div>
            </div>
          )}
        </div>
      </Section>

      <Section title="Recent Scans">
        {state.runs.length === 0 ? (
          <Muted>No scans logged yet. The next one will show up here.</Muted>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr style={{ borderBottom: '1px solid var(--iven-grid)' }}>
                  {['When', 'Sent', 'Added', 'Duplicates', 'Too old', 'Outside US', 'Wrong season', 'Expired removed', 'Failed sources'].map(h => (
                    <th
                      key={h}
                      className="text-left tabular-nums text-[11px] font-semibold tracking-[0.06em] uppercase px-2 py-2 whitespace-nowrap"
                      style={{ color: 'var(--iven-muted)' }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {state.runs.map(r => (
                  <tr key={r.id} style={{ borderBottom: '1px solid var(--iven-grid)' }}>
                    <td className="px-2 py-2 text-[12px] whitespace-nowrap" style={{ color: 'var(--iven-text)' }}>
                      {formatDateTime(r.created_at)}
                    </td>
                    <td className="px-2 py-2 tabular-nums text-[12px]" style={{ color: 'var(--iven-muted)' }}>{r.candidates}</td>
                    <td className="px-2 py-2 tabular-nums text-[12px] font-semibold" style={{ color: r.inserted > 0 ? OK : 'var(--iven-muted)' }}>
                      {r.inserted}
                      {r.capped && <span style={{ color: WARN }} title="More new postings were found than the 50-per-scan cap allows"> · capped</span>}
                    </td>
                    <td className="px-2 py-2 tabular-nums text-[12px]" style={{ color: 'var(--iven-muted)' }}>{r.skipped_duplicates}</td>
                    <td className="px-2 py-2 tabular-nums text-[12px]" style={{ color: 'var(--iven-muted)' }}>{r.skipped_stale}</td>
                    <td className="px-2 py-2 tabular-nums text-[12px]" style={{ color: 'var(--iven-muted)' }}>{r.skipped_non_us}</td>
                    <td className="px-2 py-2 tabular-nums text-[12px]" style={{ color: 'var(--iven-muted)' }}>{r.skipped_season}</td>
                    <td className="px-2 py-2 tabular-nums text-[12px]" style={{ color: 'var(--iven-muted)' }}>{r.pruned_expired}</td>
                    <td
                      className="px-2 py-2 text-[12px] max-w-[220px] truncate"
                      style={{ color: r.failed_sources.length ? WARN : 'var(--iven-muted)' }}
                      title={r.failed_sources.join('\n')}
                    >
                      {r.failed_sources.length ? `${r.failed_sources.length}: ${r.failed_sources.join(', ')}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Schedule">
        <Muted>
          The routine runs twice a day, at 8:00 AM and 6:00 PM Indiana time. The schedule itself lives in Claude, so
          changing the times is still done there.
        </Muted>
      </Section>
    </div>
  )
}
