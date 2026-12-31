'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { safeNextPath } from '@/lib/auth/access'

export default function VerifyForm() {
  const next = safeNextPath(useSearchParams().get('next'))
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const supabase = createClient()
    const { data, error: listError } = await supabase.auth.mfa.listFactors()
    if (listError || !data) {
      window.location.assign('/login')
      return
    }
    if (!data.totp.length) {
      window.location.assign(next)
      return
    }
    // Each enrolled device has its own code, and the code doesn't say which.
    let message = 'That code didn’t work. Try the newest one.'
    for (const factor of data.totp) {
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code })
      if (!verifyError) {
        window.location.assign(next)
        return
      }
      if (verifyError.status === 429) message = 'Too many tries. Wait a minute, then try again.'
    }
    setError(message)
    setCode('')
    setBusy(false)
  }

  return (
    <>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label htmlFor="code" className="sr-only">6-digit code</label>
        <input
          id="code"
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
          aria-describedby={error ? 'code-error' : undefined}
          className="w-full min-h-[56px] rounded-lg border-2 border-gold bg-white text-center text-2xl tracking-[0.35em] tabular-nums text-textPrimary"
        />
        {error && <p id="code-error" role="alert" className="text-sm text-red-800">{error}</p>}
        <button
          type="submit"
          disabled={busy || code.length !== 6}
          className="min-h-[48px] rounded-lg bg-textPrimary text-white font-medium disabled:opacity-50"
        >
          {busy ? 'Checking…' : 'Continue'}
        </button>
      </form>
      <form action="/auth/signout" method="post" className="mt-6">
        <button type="submit" className="text-sm text-textMuted underline min-h-[44px]">Sign out</button>
      </form>
    </>
  )
}
