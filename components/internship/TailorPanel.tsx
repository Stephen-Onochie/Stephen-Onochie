'use client'

import { useState } from 'react'
import { Download, FileText } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { flagLabel } from '@/lib/internship/posting-text'
import type { Application, InternshipDocument, TailorResult } from '@/types/internship'
import { Button, Pill, Select, TextArea } from './ui'

const WARN = '#A8743B'

type Track = 'auto' | 'engineering' | 'sales'

export async function downloadDocument(doc: InternshipDocument): Promise<void> {
  if (!doc.file_url) return
  const { data } = await createClient().storage
    .from('internship-docs')
    .createSignedUrl(doc.file_url, 60, { download: doc.label })
  if (data?.signedUrl) window.location.assign(data.signedUrl)
}

export default function TailorPanel({
  app,
  onDone,
  onClose,
}: {
  app: Application
  onDone: (result: TailorResult) => void
  onClose: () => void
}) {
  const [track, setTrack] = useState<Track>('auto')
  const [posting, setPosting] = useState('')
  const [askPosting, setAskPosting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<TailorResult | null>(null)

  async function tailor() {
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/internship/tailor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          application_id: app.id,
          track: track === 'auto' ? undefined : track,
          posting_text: posting.trim() || undefined,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) {
        if (data?.code === 'posting') setAskPosting(true)
        setError(data?.error ?? 'The resume took too long or the connection dropped. Try again.')
        return
      }
      setResult(data)
      onDone(data)
    } catch {
      setError('The connection dropped before the resume finished. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl p-4 flex flex-col gap-3" style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-border)' }}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[15px] font-bold" style={{ color: 'var(--iven-text)' }}>Tailored resume</span>
        <button onClick={onClose} className="text-[12px] underline underline-offset-2" style={{ color: 'var(--iven-muted)' }}>Close</button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex-1 basis-[180px]">
          <Select
            value={track}
            onChange={v => setTrack(v as Track)}
            options={[
              { value: 'auto', label: 'Pick the type from the title' },
              { value: 'engineering', label: 'Engineering resume' },
              { value: 'sales', label: 'Sales resume' },
            ]}
          />
        </div>
        <Button onClick={tailor} disabled={busy}>
          <span className="flex items-center gap-1.5">
            <FileText size={12} /> {busy ? 'Writing…' : result ? 'Make again' : 'Make resume'}
          </span>
        </Button>
      </div>
      {busy && (
        <p className="text-[12px]" style={{ color: 'var(--iven-muted)' }}>
          Reading the posting and writing from About Me. This can take a minute; keep this card open.
        </p>
      )}

      {error && <p role="alert" className="text-[13px]" style={{ color: WARN }}>{error}</p>}

      {askPosting ? (
        <TextArea
          aria-label="Job description"
          value={posting}
          onChange={e => setPosting(e.target.value)}
          placeholder="Paste the full job description"
          style={{ minHeight: 140 }}
        />
      ) : (
        <button onClick={() => setAskPosting(true)} className="self-start text-[12px] underline underline-offset-2" style={{ color: 'var(--iven-muted)' }}>
          Paste the job description instead
        </button>
      )}

      {result && (
        <div className="flex flex-col gap-3 pt-3" style={{ borderTop: '1px solid var(--iven-hair)' }}>
          <div className="flex flex-wrap gap-2">
            {result.documents.map(d => (
              <Button key={d.id} variant="ghost" onClick={() => downloadDocument(d)}>
                <span className="flex items-center gap-1.5">
                  <Download size={12} /> {d.label.endsWith('.pdf') ? 'PDF' : 'Word'}
                </span>
              </Button>
            ))}
          </div>
          <p className="text-[12px]" style={{ color: result.pages && result.pages > 1 ? WARN : 'var(--iven-muted)' }}>
            {result.pages === 1 && 'One page. '}
            {result.pages && result.pages > 1 ? `Runs to ${result.pages} pages, so trim a bullet in Word. ` : ''}
            {result.pages === null && 'Built to fit one page, but no PDF was made to confirm it. Check the length in Word. '}
            Read it once before you send it. It is also in this card&apos;s Documents tab.
          </p>
          {result.eligibility_flags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[12px]" style={{ color: 'var(--iven-soft)' }}>
              Posting says: {result.eligibility_flags.map(f => <Pill key={f} color={WARN}>{flagLabel(f)}</Pill>)}
            </div>
          )}
          <ReportList title="In the posting, but not in About Me" items={result.gaps} color={WARN} />
          <ReportList title="Covered" items={result.matched} />
          <ReportList title="Taken out because About Me doesn't back it up" items={result.removed} />
        </div>
      )}
    </div>
  )
}

function ReportList({ title, items, color }: { title: string; items: string[]; color?: string }) {
  if (!items.length) return null
  return (
    <div>
      <div className="text-[12px] font-semibold mb-1" style={{ color: color ?? 'var(--iven-text)' }}>{title}</div>
      <ul className="list-disc pl-5 text-[13px]" style={{ color: 'var(--iven-soft)' }}>
        {items.map(i => <li key={i}>{i}</li>)}
      </ul>
    </div>
  )
}
