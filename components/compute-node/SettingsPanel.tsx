'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, ExternalLink, KeyRound, Loader2, Server, Trash2 } from 'lucide-react'
import type { AgentStatus, VaultTokenStatus } from '@/types/compute-node'
import { Section, FieldRow } from '@/components/site-settings/ui'
import { installCommand } from '@/lib/compute-node/install-command'
import { DEFAULT_HOST } from '@/lib/compute-node/metrics'

interface State {
  token: VaultTokenStatus
  agents: AgentStatus[]
}

const PAT_URL =
  'https://github.com/settings/personal-access-tokens/new?name=stephenonochie.com+vault+reader&description=Read-only+access+to+obsidian-knowledge-vault+for+the+Compute+Node+mind+map&target_name=Stephen-Onochie&expires_in=365&contents=read'

export default function SettingsPanel({ onSaved }: { onSaved: () => void }) {
  const [state, setState] = useState<State | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/compute-node/settings', { cache: 'no-store' })
      const body = await r.json()
      if (!r.ok) throw new Error(body.error ?? `Error ${r.status}`)
      setState(body)
      setLoadError(null)
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  if (loadError) return <p className="text-[13px]" style={{ color: 'var(--iven-warn)' }}>{loadError}</p>
  if (!state) {
    return (
      <div className="flex items-center gap-2 text-[13px]" style={{ color: 'var(--iven-muted)' }}>
        <Loader2 size={14} className="animate-spin" /> Loading…
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 max-w-[680px]">
      <TokenSection status={state.token} onChange={s => { setState(s); onSaved() }} />
      <AgentSection agents={state.agents} onChange={load} />
    </div>
  )
}

function TokenSection({ status, onChange }: { status: VaultTokenStatus; onChange: (s: State) => void }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState<'save' | 'test' | 'remove' | null>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  async function call(method: 'PUT' | 'DELETE' | 'POST', url: string, body?: unknown) {
    const r = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
    const json = await r.json()
    if (!r.ok) throw new Error(json.error ?? `Error ${r.status}`)
    return json
  }

  async function save() {
    setBusy('save')
    setMessage(null)
    try {
      const res = await call('PUT', '/api/compute-node/settings', { token: value.trim() })
      setValue('')
      setMessage({ ok: true, text: `Saved. The token can read ${res.test.notes} notes.` })
      onChange(res)
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(null)
    }
  }

  async function test() {
    setBusy('test')
    setMessage(null)
    try {
      const res = await call('POST', '/api/compute-node/settings/test')
      setMessage({ ok: true, text: `Working. ${res.notes} notes on main (${String(res.commitSha).slice(0, 7)}).` })
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(null)
    }
  }

  async function remove() {
    if (!confirm('Remove the saved GitHub token? The mind map stops loading until a new one is added.')) return
    setBusy('remove')
    setMessage(null)
    try {
      onChange(await call('DELETE', '/api/compute-node/settings'))
      setMessage({ ok: true, text: 'Token removed.' })
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally {
      setBusy(null)
    }
  }

  return (
    <Section title="GitHub vault token">
      <p className="text-[13px] m-0 leading-relaxed" style={{ color: 'var(--iven-muted)' }}>
        The mind map reads <span className="tabular-nums">Stephen-Onochie/obsidian-knowledge-vault</span> with a fine-grained
        token. It’s stored encrypted in Supabase Vault and only used on the server; the browser never sees it again.
      </p>

      <div className="flex items-center gap-2 text-[13px]" style={{ color: 'var(--iven-text)' }}>
        <KeyRound size={14} style={{ color: status.configured ? '#5E7A4E' : 'var(--iven-muted)' }} />
        {status.configured ? (
          <span>
            {status.source === 'env' ? 'Using GITHUB_VAULT_TOKEN from Vercel' : 'Saved here'} · ends in{' '}
            <span className="tabular-nums">…{status.hint}</span>
            {status.savedAt && (
              <span style={{ color: 'var(--iven-muted)' }}> · {new Date(status.savedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
            )}
          </span>
        ) : (
          <span style={{ color: 'var(--iven-muted)' }}>No token yet</span>
        )}
      </div>

      <ol className="text-[12.5px] leading-relaxed m-0 pl-5 flex flex-col gap-1" style={{ color: 'var(--iven-muted)' }}>
        <li>
          <a href={PAT_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2" style={{ color: 'var(--iven-text)' }}>
            Create a fine-grained token <ExternalLink size={11} />
          </a>
          {' '}(name, owner, a one-year expiry and read access are pre-filled).
        </li>
        <li>Repository access: <b>Only select repositories</b> → obsidian-knowledge-vault.</li>
        <li>Permissions: leave it at <b>Contents: Read-only</b>. Nothing else.</li>
        <li>Generate, copy, paste below. It’s checked against the repo before it’s saved.</li>
      </ol>

      <FieldRow label={status.configured ? 'Replace token' : 'Token'}>
        <input
          type="password"
          value={value}
          onChange={e => setValue(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && value.trim() && save()}
          placeholder="github_pat_…"
          autoComplete="off"
          spellCheck={false}
          className="w-full tabular-nums text-[13px] px-3 py-2 rounded outline-none"
          style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-grid)', color: 'var(--iven-text)' }}
        />
      </FieldRow>

      <div className="flex flex-wrap items-center gap-2">
        <PrimaryButton onClick={save} disabled={!value.trim() || busy != null}>
          {busy === 'save' ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Save token
        </PrimaryButton>
        {status.configured && (
          <SecondaryButton onClick={test} disabled={busy != null}>
            {busy === 'test' && <Loader2 size={13} className="animate-spin" />} Test connection
          </SecondaryButton>
        )}
        {status.source === 'settings' && (
          <SecondaryButton onClick={remove} disabled={busy != null}>
            <Trash2 size={13} /> Remove
          </SecondaryButton>
        )}
      </div>
      {message && (
        <p className="text-[12.5px] m-0" role="status" style={{ color: message.ok ? '#5E7A4E' : 'var(--iven-warn)' }}>
          {message.text}
        </p>
      )}
    </Section>
  )
}

function AgentSection({ agents, onChange }: { agents: AgentStatus[]; onChange: () => void }) {
  const [host, setHost] = useState(agents[0]?.host_name ?? DEFAULT_HOST)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [issued, setIssued] = useState<{ host: string; config: string } | null>(null)
  const [copied, setCopied] = useState(false)

  async function register(target: string) {
    const existing = agents.some(a => a.host_name === target.trim().toUpperCase())
    if (existing && !confirm(`Issue a new key for ${target.toUpperCase()}? The PC stops reporting until its config file is updated.`)) return
    setBusy(true)
    setError(null)
    setCopied(false)
    try {
      const r = await fetch('/api/compute-node/settings/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ host_name: target }),
      })
      const body = await r.json()
      if (!r.ok) throw new Error(body.error ?? `Error ${r.status}`)
      setIssued({ host: body.host_name, config: JSON.stringify(body.config, null, 2) })
      onChange()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function remove(h: string) {
    if (!confirm(`Remove ${h}? It stops being able to report. Past metrics stay.`)) return
    const r = await fetch(`/api/compute-node/settings/agent?host=${encodeURIComponent(h)}`, { method: 'DELETE' })
    if (!r.ok) setError((await r.json()).error ?? `Error ${r.status}`)
    onChange()
  }

  return (
    <Section title="PC agent">
      <p className="text-[13px] m-0 leading-relaxed" style={{ color: 'var(--iven-muted)' }}>
        The tower reports through a small PowerShell agent (<span className="tabular-nums">compute-node-agent/</span> in the site
        repo). Register the PC, then paste the one command it gives you into PowerShell on the tower. Only a hash of the key
        is stored here.
      </p>

      {agents.length > 0 && (
        <ul className="list-none m-0 p-0 flex flex-col gap-2">
          {agents.map(a => (
            <li key={a.host_name} className="flex items-center gap-3 text-[13px] rounded-lg px-3 py-2" style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-grid)' }}>
              <Server size={14} style={{ color: 'var(--iven-accent)' }} />
              <span className="tabular-nums font-semibold" style={{ color: 'var(--iven-text)' }}>{a.host_name}</span>
              <span className="tabular-nums text-[11px]" style={{ color: 'var(--iven-muted)' }}>
                key …{a.key_hint}
                {a.key_created_at && ` · ${new Date(a.key_created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`}
              </span>
              <div className="ml-auto flex items-center gap-1">
                <SecondaryButton onClick={() => register(a.host_name)} disabled={busy}>New key</SecondaryButton>
                <button onClick={() => remove(a.host_name)} className="p-1.5" aria-label={`Remove ${a.host_name}`} style={{ color: 'var(--iven-muted)' }}>
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {agents.length === 0 && (
        <div className="flex flex-wrap items-end gap-2">
          <FieldRow label="Windows computer name">
            <input
              value={host}
              onChange={e => setHost(e.target.value)}
              className="w-[220px] tabular-nums text-[13px] px-3 py-2 rounded outline-none uppercase"
              style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-grid)', color: 'var(--iven-text)' }}
            />
          </FieldRow>
          <PrimaryButton onClick={() => register(host)} disabled={busy || !host.trim()}>
            {busy && <Loader2 size={13} className="animate-spin" />} Register PC
          </PrimaryButton>
        </div>
      )}

      {issued && (
        <div className="flex flex-col gap-2 rounded-lg p-3" style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-accent)' }}>
          <div className="text-[12.5px]" style={{ color: 'var(--iven-text)' }}>
            On {issued.host}, open PowerShell as Administrator (or SSH in and run <span className="tabular-nums">powershell</span>) and
            paste this. It downloads the agent, installs it as a startup task and sends a test report. It holds the PC’s key and
            won’t be shown again.
          </div>
          <pre className="font-mono text-[11.5px] m-0 max-h-64 p-3 rounded overflow-auto" style={{ background: 'var(--iven-surface)', color: 'var(--iven-text)' }}>
            {installCommand(issued.config)}
          </pre>
          <div className="flex gap-2">
            <SecondaryButton
              onClick={async () => {
                await navigator.clipboard.writeText(installCommand(issued.config))
                setCopied(true)
              }}
            >
              {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy command'}
            </SecondaryButton>
            <SecondaryButton onClick={() => setIssued(null)}>Done</SecondaryButton>
          </div>
        </div>
      )}
      {error && <p className="text-[12.5px] m-0" style={{ color: 'var(--iven-warn)' }}>{error}</p>}
    </Section>
  )
}

function PrimaryButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className="flex items-center gap-1.5 tabular-nums text-[11px] font-semibold uppercase tracking-[0.06em] px-4 py-2 rounded-lg disabled:opacity-45"
      style={{ background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' }}
    >
      {children}
    </button>
  )
}

function SecondaryButton({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className="flex items-center gap-1.5 tabular-nums text-[11px] uppercase tracking-[0.06em] px-3 py-2 rounded-lg disabled:opacity-45"
      style={{ background: 'transparent', border: '1px solid var(--iven-grid)', color: 'var(--iven-text)' }}
    >
      {children}
    </button>
  )
}
