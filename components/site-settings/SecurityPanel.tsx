'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Loader2 } from 'lucide-react'
import { Section, FieldRow, Input } from './ui'

interface Device {
  id: string
  name: string
  created: string
}

interface Enrollment {
  id: string
  qr: string
  secret: string
  uri: string
}

const buttonClass = 'text-[13px] font-semibold px-4 min-h-[44px] rounded disabled:opacity-50'
const primary = { background: 'var(--iven-text)', color: 'var(--iven-bg)' }
const secondary = { border: '1px solid var(--iven-grid)', color: 'var(--iven-text)' }

export default function SecurityPanel({ supabase }: { supabase: SupabaseClient }) {
  const [devices, setDevices] = useState<Device[] | null>(null)
  const [name, setName] = useState('')
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.listFactors()
    if (error) setError(error.message)
    setDevices((data?.totp ?? []).map(f => ({ id: f.id, name: f.friendly_name || 'Authenticator', created: f.created_at })))
  }, [supabase])

  useEffect(() => {
    load()
  }, [load])

  async function start() {
    setBusy(true)
    setError(null)
    // Setups that were started and never finished would block reusing the name.
    const { data: existing } = await supabase.auth.mfa.listFactors()
    for (const f of existing?.all ?? []) {
      if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id })
    }
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: name.trim() || `Device ${(devices?.length ?? 0) + 1}`,
      issuer: 'stephenonochie.com',
    })
    setBusy(false)
    if (error || !data) {
      setError(error?.message ?? 'Could not start setup')
      return
    }
    setEnrollment({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri })
  }

  async function confirm(e: React.FormEvent) {
    e.preventDefault()
    if (!enrollment) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: enrollment.id, code })
    setBusy(false)
    setCode('')
    if (error) {
      setError('That code didn’t work. Try the newest one.')
      return
    }
    setEnrollment(null)
    setName('')
    load()
  }

  async function remove(device: Device) {
    const last = devices?.length === 1
    const warning = last
      ? `Remove ${device.name}? It's your only device, so two-factor will turn off.`
      : `Remove ${device.name}?`
    if (!window.confirm(warning)) return
    setError(null)
    const { error } = await supabase.auth.mfa.unenroll({ factorId: device.id })
    if (error) setError(error.message)
    load()
  }

  if (!devices) {
    return (
      <div className="flex items-center gap-2 text-[13px]" style={{ color: 'var(--iven-muted)' }}>
        <Loader2 size={14} className="animate-spin" /> Loading…
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 max-w-[620px]">
      <Section title={devices.length ? 'Two-factor is on' : 'Two-factor is off'}>
        <p className="text-[13px] leading-relaxed" style={{ color: 'var(--iven-text)' }}>
          {devices.length === 0 && 'Add an authenticator app and every sign-in will ask for its code after Google.'}
          {devices.length === 1 && 'Add a second device as a backup, so losing one doesn’t lock you out.'}
          {devices.length > 1 && 'Every new sign-in asks for a code. Any of these devices works.'}
        </p>
        {devices.map(d => (
          <div key={d.id} className="flex items-center justify-between gap-3">
            <span className="text-[13px]" style={{ color: 'var(--iven-text)' }}>
              {d.name}
              <span className="ml-2" style={{ color: 'var(--iven-muted)' }}>
                added {new Date(d.created).toLocaleDateString('en-US', { timeZone: 'America/New_York' })}
              </span>
            </span>
            <button type="button" onClick={() => remove(d)} className={buttonClass} style={secondary}>
              Remove
            </button>
          </div>
        ))}
      </Section>

      <Section title="Add a device">
        {!enrollment ? (
          <>
            <FieldRow label="Device name">
              <Input value={name} onChange={setName} placeholder="iPhone" />
            </FieldRow>
            <button type="button" onClick={start} disabled={busy} className={`${buttonClass} self-start`} style={primary}>
              {busy ? 'Starting…' : 'Set up'}
            </button>
          </>
        ) : (
          <form onSubmit={confirm} className="flex flex-col gap-4">
            <p className="text-[13px] leading-relaxed" style={{ color: 'var(--iven-text)' }}>
              Scan this with your authenticator app, then type the 6-digit code it shows.
            </p>
            <img src={enrollment.qr} alt="Setup QR code" width={200} height={200} className="rounded bg-white p-2" />
            <p className="text-[13px] leading-relaxed" style={{ color: 'var(--iven-muted)' }}>
              On this phone?{' '}
              <a href={enrollment.uri} className="underline" style={{ color: 'var(--iven-text)' }}>
                Open in your authenticator app
              </a>{' '}
              or enter this key: <code className="select-all break-all">{enrollment.secret}</code>
            </p>
            <FieldRow label="6-digit code">
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
                className="w-40 text-[18px] tracking-[0.2em] tabular-nums px-3 py-2 rounded"
                style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-grid)', color: 'var(--iven-text)' }}
              />
            </FieldRow>
            <div className="flex gap-3">
              <button type="submit" disabled={busy || code.length !== 6} className={buttonClass} style={primary}>
                {busy ? 'Checking…' : 'Turn on'}
              </button>
              <button type="button" onClick={() => setEnrollment(null)} className={buttonClass} style={secondary}>
                Cancel
              </button>
            </div>
          </form>
        )}
        {error && <p role="alert" className="text-[13px]" style={{ color: 'var(--iven-text)' }}>{error}</p>}
      </Section>
    </div>
  )
}
