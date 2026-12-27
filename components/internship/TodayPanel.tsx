'use client'

import { memo, useEffect, useRef, useState } from 'react'
import { ChevronDown, ExternalLink, UserRound } from 'lucide-react'
import type { Application, Contact } from '@/types/internship'
import type { PostingCheck } from '@/lib/internship/posting'
import { flagLabel } from '@/lib/internship/posting-text'
import type { TodayQueue } from '@/lib/internship/queue'
import { hoursSincePosted, postedAgoLabel } from '@/lib/internship/expiry'
import { Button, Pill } from './ui'

const OPEN_KEY = 'internship-today-open'
// Each round can knock picks out and bring in unread ones; stop there rather
// than reading the whole board.
const MAX_ROUNDS = 4

export default memo(TodayPanel)

function TodayPanel({
  queue,
  warm,
  salesPaused,
  onOpen,
  onChecked,
  onApplied,
}: {
  queue: TodayQueue
  warm: Map<string, Contact[]>
  salesPaused: boolean
  onOpen: (a: Application) => void
  onChecked: (checks: PostingCheck[]) => void
  onApplied: (a: Application) => void
}) {
  const [open, setOpen] = useState(() => {
    try {
      return window.localStorage.getItem(OPEN_KEY) !== '0'
    } catch {
      return true
    }
  })
  const [checking, setChecking] = useState(false)
  const rounds = useRef(0)
  const asked = useRef(new Set<string>())

  const unread = queue.picks.filter(p => !p.app.eligibility_checked_at && p.app.job_url).map(p => p.app.id)
  const unreadKey = unread.join(',')

  useEffect(() => {
    const ids = unreadKey.split(',').filter(id => id && !asked.current.has(id))
    if (!open || !ids.length || rounds.current >= MAX_ROUNDS) return
    rounds.current++
    ids.forEach(id => asked.current.add(id))
    setChecking(true)
    fetch('/api/internship/postings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    })
      .then(res => (res.ok ? res.json() : { checked: [] }))
      .then(data => onChecked(data.checked))
      .catch(() => {})
      .finally(() => setChecking(false))
  }, [open, unreadKey, onChecked])

  function toggle() {
    setOpen(o => {
      try {
        window.localStorage.setItem(OPEN_KEY, o ? '0' : '1')
      } catch {
        // Private windows refuse storage; the panel still opens and closes.
      }
      return !o
    })
  }

  const left = Math.max(0, queue.target - queue.done)
  return (
    <section
      aria-label="Today's applications"
      className="rounded-2xl mb-5"
      style={{ background: 'var(--iven-surface)', border: '1px solid var(--iven-grid)' }}
    >
      <button onClick={toggle} aria-expanded={open} className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left">
        <span className="text-[16px] font-bold" style={{ color: 'var(--iven-text)' }}>
          Today&apos;s {queue.target}
          <span className="ml-3 text-[13px] font-normal tabular-nums" style={{ color: 'var(--iven-soft)' }}>
            {left === 0 ? `Done for today, ${queue.done} sent` : `${queue.done} sent, ${left} to go`}
          </span>
        </span>
        <ChevronDown size={16} style={{ color: 'var(--iven-muted)', transform: open ? 'rotate(180deg)' : undefined }} />
      </button>

      {open && (
        <div className="px-5 pb-4">
          {queue.picks.length > 0 && (
            <ol className="flex flex-col">
              {queue.picks.map(({ app, track, reasons }) => {
                const known = warm.get(app.id)
                return (
                  <li
                    key={app.id}
                    className="flex items-center gap-3 py-2.5"
                    style={{ borderTop: '1px solid var(--iven-hair)' }}
                  >
                    <button onClick={() => onOpen(app)} className="flex-1 min-w-0 text-left">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-[14px] font-semibold" style={{ color: 'var(--iven-text)' }}>{app.company}</span>
                        <Pill color={track === 'sales' ? '#7C8C5A' : '#5A7C8C'}>{track === 'sales' ? 'Sales' : 'Engineering'}</Pill>
                        {app.eligibility_flags.map(f => <Pill key={f} color="#A8743B">{flagLabel(f)}</Pill>)}
                      </span>
                      <span className="block text-[13px] truncate" style={{ color: 'var(--iven-soft)' }}>{app.role_title}</span>
                      <span className="flex flex-wrap items-center gap-x-2 text-[12px]" style={{ color: 'var(--iven-muted)' }}>
                        {known && (
                          <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--iven-text)' }}>
                            <UserRound size={11} /> Ask {known.map(c => c.name).join(', ')} first
                          </span>
                        )}
                        <span>{postedAgoLabel(hoursSincePosted(app))}</span>
                        {reasons.filter(r => !r.startsWith('Posted') && !r.startsWith('You know')).map(r => <span key={r}>{r}</span>)}
                      </span>
                    </button>
                    {app.job_url && (
                      <a
                        href={app.job_url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open the ${app.company} posting`}
                        className="p-2 flex-shrink-0"
                        style={{ color: 'var(--iven-muted)' }}
                      >
                        <ExternalLink size={16} />
                      </a>
                    )}
                    <Button variant="ghost" onClick={() => onApplied(app)} title="Move this card to Applied">Applied</Button>
                  </li>
                )
              })}
            </ol>
          )}
          {left > 0 && queue.picks.length < left && (
            <p className="text-[13px] py-2" style={{ color: 'var(--iven-soft)' }}>
              Only {queue.picks.length} on the board {queue.picks.length === 1 ? 'fits' : 'fit'} right now. The next scan adds more.
            </p>
          )}
          <p className="text-[12px] pt-3" style={{ color: 'var(--iven-muted)', borderTop: '1px solid var(--iven-hair)' }}>
            {checking
              ? 'Reading these postings for class-year, GPA and citizenship rules…'
              : [
                  queue.ineligible > 0 && `${queue.ineligible} skipped because the posting rules out sophomores.`,
                  salesPaused && queue.salesAvailable === 0 && 'No sales postings: the Tech Sales area is paused in Sources, so engineering fills those spots.',
                  'Open a card and press Tailor before you apply. Change the mix in Settings.',
                ].filter(Boolean).join(' ')}
          </p>
        </div>
      )}
    </section>
  )
}
