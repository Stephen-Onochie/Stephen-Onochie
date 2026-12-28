'use client'

import { useEffect, useState } from 'react'
import { Button, Field, TextInput } from './ui'

interface Status { connected: boolean; hint: string | null }

export default function OneDriveConnect() {
  const [status, setStatus] = useState<Status | null>(null)
  const [editing, setEditing] = useState(false)
  const [url, setUrl] = useState('')
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/internship/onedrive')
      .then(res => (res.ok ? res.json() : Promise.reject()))
      .then(setStatus)
      .catch(() => setError('Could not check the OneDrive connection. Reload to try again.'))
  }, [])

  async function connect() {
    setBusy(true)
    setError('')
    const res = await fetch('/api/internship/onedrive', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, token }),
    }).catch(() => null)
    const data = await res?.json().catch(() => null)
    setBusy(false)
    if (!res?.ok || !data) return setError(data?.error ?? 'The connection dropped. Try again.')
    setStatus(data)
    setUrl('')
    setToken('')
    setEditing(false)
  }

  return (
    <div className="flex flex-col gap-3 text-[13px]" style={{ color: 'var(--iven-text)' }}>
      {status?.connected && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>Connected. Tailor saves each PDF to Career / Tailored Resumes. Token ends in {status.hint}.</span>
          {!editing && <Button variant="ghost" onClick={() => setEditing(true)}>Replace token</Button>}
        </div>
      )}
      {status && (!status.connected || editing) && (
        <>
          <ol className="list-decimal pl-5 leading-relaxed" style={{ color: 'var(--iven-soft)' }}>
            <li>
              Open <a href="https://claude.ai/code/routines" target="_blank" rel="noreferrer" className="underline underline-offset-2">claude.ai/code/routines</a> and
              open the &quot;Tailored resume to OneDrive&quot; task with the {'</>'} icon. One with a clock icon can&apos;t make a token.
            </li>
            <li>In the menu next to its name, choose Edit. Under Trigger, open API and copy the Fire URL.</li>
            <li>Copy the token too. Claude shows it only once, when the task is created or when you press Generate token or Regenerate.</li>
          </ol>
          <Field label="Fire URL">
            <TextInput autoComplete="off" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://api.anthropic.com/v1/claude_code/routines/trig_…/fire" />
          </Field>
          <Field label="Task token">
            <TextInput type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)} placeholder="sk-ant-oat01-…" />
          </Field>
          <div className="flex gap-2">
            <Button onClick={connect} disabled={busy || !url.trim() || !token.trim()}>{busy ? 'Checking…' : 'Connect'}</Button>
            {editing && <Button variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>}
          </div>
        </>
      )}
      {error && <p role="alert" style={{ color: '#A8743B' }}>{error}</p>}
    </div>
  )
}
