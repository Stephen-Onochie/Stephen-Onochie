'use client'

import { useState } from 'react'
import { Check, Pencil } from 'lucide-react'
import { formatWhen, hasClosed, notOpenYet } from '@/lib/study/assignments'
import { formatPoints } from '@/lib/study/grades'
import { READINESS_COLOR } from '@/lib/study/courses'
import type { StudyAssignment } from '@/types/study'
import { field, primaryButton, quietButton, shortDate } from './ui'

// Ticking a scored item asks for the score first; skipping it still marks the
// item done, so the score can be added later from the edit form.
export default function AssignmentRow({
  a,
  color,
  courseCode,
  today,
  onComplete,
  onReopen,
  onEdit,
  bordered,
}: {
  a: StudyAssignment
  color: string
  courseCode?: string
  today: string
  onComplete: (a: StudyAssignment, earned: number | null) => void
  onReopen: (a: StudyAssignment) => void
  onEdit?: (a: StudyAssignment) => void
  bordered?: boolean
}) {
  const [asking, setAsking] = useState(false)
  const [draft, setDraft] = useState('')
  const done = a.status === 'done'
  const skipped = a.status === 'skipped'
  const closed = !done && hasClosed(a)
  const locked = notOpenYet(a)
  const late = !done && !closed && a.target_date !== null && a.target_date < today

  const tick = () => {
    if (done) return onReopen(a)
    if (a.points_possible !== null) return setAsking(true)
    onComplete(a, null)
  }

  const save = (withScore: boolean) => {
    const n = Number(draft)
    const earned = withScore && draft.trim() !== '' && Number.isFinite(n) ? Math.max(0, n) : null
    setAsking(false)
    setDraft('')
    onComplete(a, earned)
  }

  const meta = [
    courseCode,
    locked && a.opens_at ? `opens ${formatWhen(a.opens_at)}` : null,
    a.due_at ? `${closed ? 'closed' : 'closes'} ${formatWhen(a.due_at)}` : null,
    a.target_date && !done ? `plan: ${shortDate(a.target_date)}` : null,
  ].filter(Boolean)

  return (
    <div className="px-4 py-3" style={{ borderTop: bordered ? '1px solid var(--iven-grid)' : 'none', opacity: done || skipped ? 0.7 : 1 }}>
      <div className="flex items-start gap-3">
        <button
          onClick={tick}
          disabled={skipped}
          aria-pressed={done}
          aria-label={done ? `Reopen ${a.title}` : `Mark ${a.title} done`}
          className="mt-0.5 flex-none w-5 h-5 rounded-full flex items-center justify-center"
          style={{ border: `1.5px solid ${done ? color : 'var(--iven-muted)'}`, background: done ? color : 'transparent' }}
        >
          {done && <Check size={13} color="#fff" strokeWidth={3} />}
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span
              className="text-sm font-semibold"
              style={{ color: 'var(--iven-text)', textDecoration: done || skipped ? 'line-through' : 'none' }}
            >
              {a.title}
            </span>
            {a.kind === 'exam' && !done && (
              <span className="text-[11px] font-semibold uppercase" style={{ color: color, letterSpacing: '0.06em' }}>Exam</span>
            )}
            {late && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold" style={{ background: READINESS_COLOR.red, color: '#fff' }}>
                Planned {shortDate(a.target_date!)}
              </span>
            )}
            {closed && !skipped && (
              <span className="text-[11px] font-semibold" style={{ color: READINESS_COLOR.red }}>Missed</span>
            )}
          </div>
          {meta.length > 0 && (
            <div className="text-xs mt-0.5 tabular-nums" style={{ color: 'var(--iven-soft)' }}>{meta.join(' · ')}</div>
          )}
          {done && a.points_earned !== null && a.points_possible !== null && (
            <div className="text-xs mt-0.5 tabular-nums font-semibold" style={{ color: 'var(--iven-text)' }}>
              {formatPoints(a.points_earned)} / {formatPoints(a.points_possible)} pts
            </div>
          )}
          {a.notes && <div className="text-xs mt-1 whitespace-pre-wrap" style={{ color: 'var(--iven-soft)' }}>{a.notes}</div>}
        </div>
        {onEdit && (
          <button onClick={() => onEdit(a)} aria-label={`Edit ${a.title}`} className="flex-none p-1" style={{ color: 'var(--iven-muted)' }}>
            <Pencil size={15} />
          </button>
        )}
      </div>
      {asking && (
        <form
          className="mt-2.5 ml-8 p-3 rounded-lg flex flex-wrap items-center gap-2"
          style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-grid)' }}
          onSubmit={ev => {
            ev.preventDefault()
            save(true)
          }}
        >
          <label htmlFor={`pts-${a.id}`} className="text-sm font-semibold" style={{ color: 'var(--iven-text)' }}>
            Score
          </label>
          <input
            id={`pts-${a.id}`}
            autoFocus
            inputMode="decimal"
            value={draft}
            onChange={ev => setDraft(ev.target.value)}
            className="w-20 px-2 py-1.5 rounded-lg tabular-nums text-sm"
            style={field}
          />
          <span className="text-sm tabular-nums" style={{ color: 'var(--iven-soft)' }}>of {formatPoints(a.points_possible!)} pts</span>
          <button type="submit" className="px-3 py-1.5 rounded-lg text-sm font-semibold" style={primaryButton}>Save</button>
          <button type="button" onClick={() => save(false)} className="px-3 py-1.5 rounded-lg text-sm" style={quietButton}>
            Done, no score yet
          </button>
          <button type="button" onClick={() => setAsking(false)} className="px-2 py-1.5 text-sm underline" style={{ color: 'var(--iven-muted)' }}>
            Cancel
          </button>
        </form>
      )}
    </div>
  )
}
