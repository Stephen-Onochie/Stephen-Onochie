'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { flagLabel } from '@/lib/internship/posting-text'
import type { InternshipDocument, TailorResult } from '@/types/internship'
import { Pill } from './ui'

const WARN = '#A8743B'
const POLL_MS = 8000
const POLL_FOR_MS = 6 * 60_000

export async function requestTailor(applicationId: string): Promise<TailorResult> {
  let res: Response
  try {
    res = await fetch('/api/internship/tailor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ application_id: applicationId }),
    })
  } catch {
    throw new Error('The connection dropped before the resume finished. Try again.')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) throw new Error(data?.error ?? 'The resume took too long. Try again.')
  return data
}

/** Follows one resume until the copy task has put it in OneDrive. */
function useOneDriveCopy(doc: InternshipDocument, waiting: boolean) {
  const supabase = useMemo(() => createClient(), [])
  const [state, setState] = useState<{ url: string | null; saved: boolean; late: boolean }>({ url: null, saved: false, late: false })
  useEffect(() => {
    setState({ url: null, saved: false, late: false })
    if (!waiting) return
    const until = Date.now() + POLL_FOR_MS
    const timer = setInterval(async () => {
      const { data } = await supabase.from('internship_documents').select('synced_at, external_url').eq('id', doc.id).maybeSingle()
      if (data?.synced_at) {
        setState({ url: data.external_url, saved: true, late: false })
        clearInterval(timer)
      } else if (Date.now() > until) {
        setState(s => ({ ...s, late: true }))
        clearInterval(timer)
      }
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [supabase, doc.id, waiting])
  return state
}

export default function TailorReport({ result }: { result: TailorResult }) {
  const copy = useOneDriveCopy(result.document, result.onedrive === 'sent')
  return (
    <div className="rounded-xl p-4 flex flex-col gap-3" style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-border)' }}>
      <div>
        <div className="text-[15px] font-bold break-all" style={{ color: 'var(--iven-text)' }}>{result.document.label}</div>
        <p role="status" className="text-[13px]" style={{ color: result.onedrive === 'sent' && !copy.late ? 'var(--iven-soft)' : WARN }}>
          {copy.saved ? (
            <>
              Saved to OneDrive, in Tailored Resumes.{' '}
              {copy.url && <a href={copy.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">Open it</a>}
            </>
          ) : result.onedrive === 'not_connected' ? (
            'OneDrive isn’t connected yet, so this waits for the next copy at 12:43 PM or 8:43 PM. Connect it in Settings.'
          ) : result.onedrive === 'failed' ? (
            'The OneDrive copy didn’t start. The next copy at 12:43 PM or 8:43 PM picks it up.'
          ) : copy.late ? (
            'Still not in OneDrive. The next copy at 12:43 PM or 8:43 PM picks it up if this one failed.'
          ) : (
            'Saving to OneDrive… usually a minute or two.'
          )}
        </p>
      </div>
      {result.posting_copy_url && (
        <p className="text-[13px]" style={{ color: WARN }}>
          Their site blocked the tracker, so this used{' '}
          <a href={result.posting_copy_url} target="_blank" rel="noreferrer" className="underline underline-offset-2">another copy of the posting</a>
          . Check that it matches.
        </p>
      )}
      {result.eligibility_flags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[13px]" style={{ color: 'var(--iven-soft)' }}>
          Posting says: {result.eligibility_flags.map(f => <Pill key={f} color={WARN}>{flagLabel(f)}</Pill>)}
        </div>
      )}
      <ReportList title="They ask for this and About Me doesn’t show it" items={result.gaps} color={WARN} />
      <ReportList title="Covered" items={result.matched} />
      <ReportList title="Taken out because About Me doesn’t back it up" items={result.removed} />
    </div>
  )
}

function ReportList({ title, items, color }: { title: string; items: string[]; color?: string }) {
  if (!items.length) return null
  return (
    <div>
      <div className="text-[13px] font-semibold mb-1" style={{ color: color ?? 'var(--iven-text)' }}>{title}</div>
      <ul className="list-disc pl-5 text-[13px]" style={{ color: 'var(--iven-soft)' }}>
        {items.map(i => <li key={i}>{i}</li>)}
      </ul>
    </div>
  )
}
