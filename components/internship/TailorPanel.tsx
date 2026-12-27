'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { flagLabel } from '@/lib/internship/posting-text'
import { TAILOR_STAGES, tailorPercent, type TailorStage } from '@/lib/internship/tailor-progress'
import type { InternshipDocument, TailorResult } from '@/types/internship'
import { Pill } from './ui'

const WARN = '#A8743B'
const POLL_MS = 8000
const POLL_FOR_MS = 6 * 60_000

export function TailorProgress({ stage, since }: { stage: TailorStage; since: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])
  const percent = tailorPercent(stage, now - since)
  const { label } = TAILOR_STAGES[stage]
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span role="status" style={{ color: 'var(--iven-text)' }}>{label}…</span>
        <span className="tabular-nums font-semibold" style={{ color: 'var(--iven-text)' }}>{percent}%</span>
      </div>
      <div
        role="progressbar"
        aria-label="Tailoring your resume"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}%, ${label}`}
        className="h-2 rounded-full overflow-hidden"
        style={{ background: 'var(--iven-grid)' }}
      >
        <div
          className="h-full w-full rounded-full origin-left transition-transform duration-500 ease-out motion-reduce:transition-none"
          style={{ background: 'var(--iven-accent)', transform: `translateX(${percent - 100}%)` }}
        />
      </div>
    </div>
  )
}

/** Follows one resume until the copy task has put it in OneDrive. */
function useOneDriveCopy(doc: InternshipDocument, waiting: boolean) {
  const supabase = useMemo(() => createClient(), [])
  const [state, setState] = useState<{ url: string | null; saved: boolean; late: boolean }>({ url: null, saved: false, late: false })
  useEffect(() => {
    setState({ url: null, saved: false, late: false })
    if (!waiting) return
    const until = Date.now() + POLL_FOR_MS
    const check = async () => {
      const { data } = await supabase.from('internship_documents').select('synced_at, external_url').eq('id', doc.id).maybeSingle()
      if (data?.synced_at) {
        setState({ url: data.external_url, saved: true, late: false })
        clearInterval(timer)
      } else if (Date.now() > until) {
        setState(s => ({ ...s, late: true }))
        clearInterval(timer)
      }
    }
    const timer = setInterval(check, POLL_MS)
    void check()
    return () => clearInterval(timer)
  }, [supabase, doc.id, waiting])
  return state
}

export default function TailorReport({ result, since }: { result: TailorResult; since: number }) {
  const copy = useOneDriveCopy(result.document, result.onedrive === 'sent')
  const copying = result.onedrive === 'sent' && !copy.saved && !copy.late
  return (
    <div className="rounded-xl p-4 flex flex-col gap-3" style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-border)' }}>
      <div>
        <div className="text-[15px] font-bold break-all" style={{ color: 'var(--iven-text)' }}>{result.document.label}</div>
        {copying ? <TailorProgress stage="copying" since={since} /> : (
        <p role="status" className="text-[13px]" style={{ color: copy.saved ? 'var(--iven-soft)' : WARN }}>
          {copy.saved ? (
            <>
              Saved to OneDrive, in Tailored Resumes.{' '}
              {copy.url && <a href={copy.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">Open it</a>}
            </>
          ) : result.onedrive === 'not_connected' ? (
            'OneDrive isn’t connected yet, so this waits for the next copy at 12:43 PM or 8:43 PM. Connect it in Settings.'
          ) : result.onedrive === 'failed' ? (
            'The OneDrive copy didn’t start. The next copy at 12:43 PM or 8:43 PM picks it up.'
          ) : (
            'Still not in OneDrive. The next copy at 12:43 PM or 8:43 PM picks it up if this one failed.'
          )}
        </p>
        )}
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
