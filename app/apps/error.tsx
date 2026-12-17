'use client'

import Link from 'next/link'
import { useEffect } from 'react'

// Catches a crash inside one mini app so the shell, the other apps and the
// navigation keep working.
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('mini app crashed', error)
  }, [error])

  return (
    <div className="mx-auto flex max-w-md flex-col gap-4 px-6 py-20 font-ui">
      <h1 className="text-2xl font-semibold" style={{ color: 'var(--iven-text)' }}>
        This app hit an error
      </h1>
      <p className="text-[15px] leading-relaxed" style={{ color: 'var(--iven-soft)' }}>
        Your data is safe, and the rest of the site still works.
      </p>
      <pre
        className="overflow-x-auto whitespace-pre-wrap rounded-lg p-3 font-mono text-[12px]"
        style={{ background: 'var(--iven-surface)', color: 'var(--iven-text)' }}
      >
        {error.message || 'Unknown error'}
        {error.digest ? `\n${error.digest}` : ''}
      </pre>
      <div className="flex gap-3">
        <button
          onClick={reset}
          className="min-h-11 rounded-lg px-5 text-[15px] font-semibold"
          style={{ background: 'var(--iven-accent)', color: 'var(--iven-on-accent)' }}
        >
          Try again
        </button>
        <Link href="/apps" className="flex min-h-11 items-center px-3 text-[15px] underline underline-offset-4" style={{ color: 'var(--iven-text)' }}>
          Back to home
        </Link>
      </div>
    </div>
  )
}
