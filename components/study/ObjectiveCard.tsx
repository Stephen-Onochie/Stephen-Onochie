'use client'

import { useState } from 'react'
import { Check } from 'lucide-react'
import { READINESS_COLOR } from '@/lib/study/courses'
import type { StudyObjective } from '@/types/study'
import { card, field, minutesLabel, primaryButton, quietButton, shortDate } from './ui'

// Topic and exam objectives finish with one answer (clean? / score), asked
// whenever every step is ticked, so a reload mid-answer can't strand a card.
export function needsAnswer(o: StudyObjective) {
  return o.kind === 'exam' || (o.kind === 'topic' && !!o.topic_id)
}

export default function ObjectiveCard({
  o,
  color,
  today,
  onToggleStep,
  onComplete,
  onPatch,
}: {
  o: StudyObjective
  color: string
  today: string
  onToggleStep: (o: StudyObjective, index: number) => void
  onComplete: (o: StudyObjective, opts: { clean?: boolean; score?: number | null }) => void
  onPatch: (id: string, patch: Partial<StudyObjective>) => void
}) {
  const [scoreDraft, setScoreDraft] = useState('')
  const done = !!o.done_at
  const carried = !done && o.plan_date < today
  const ahead = o.original_date > today
  const asking = !done && o.steps.length > 0 && o.steps.every(s => s.done)

  return (
    <article className="p-4" style={{ ...card, borderLeft: `4px solid ${color}`, opacity: done ? 0.7 : 1 }}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-base font-semibold m-0" style={{ color: 'var(--iven-text)', textDecoration: done ? 'line-through' : 'none' }}>
          {o.title}
        </h3>
        <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--iven-muted)' }}>
          {carried && (
            <span className="px-2 py-0.5 rounded-full font-semibold" style={{ background: READINESS_COLOR.red, color: '#fff' }}>
              Carried from {shortDate(o.plan_date)}
            </span>
          )}
          {ahead && (
            <span className="px-2 py-0.5 rounded-full font-semibold" style={{ background: READINESS_COLOR.green, color: '#fff' }}>
              Ahead of schedule
            </span>
          )}
          {ahead && !done && (
            <button onClick={() => onPatch(o.id, { plan_date: o.original_date })} className="font-semibold underline" style={{ color: 'var(--iven-muted)' }}>
              Put back
            </button>
          )}
          <span className="tabular-nums">{minutesLabel(o.minutes)}</span>
        </div>
      </div>
      {o.detail && <p className="text-sm mt-1.5 mb-0" style={{ color: 'var(--iven-soft)' }}>{o.detail}</p>}
      <ul className="list-none p-0 mt-3 mb-0 flex flex-col gap-1.5">
        {o.steps.map((s, i) => (
          <li key={i}>
            <button onClick={() => onToggleStep(o, i)} aria-pressed={s.done} className="w-full flex items-start gap-3 text-left px-2 py-1.5 rounded-lg">
              <span
                className="mt-0.5 flex-none w-5 h-5 rounded-md flex items-center justify-center"
                style={{ border: `1.5px solid ${s.done ? color : 'var(--iven-muted)'}`, background: s.done ? color : 'transparent' }}
              >
                {s.done && <Check size={14} color="#fff" strokeWidth={3} />}
              </span>
              <span className="text-sm" style={{ color: s.done ? 'var(--iven-muted)' : 'var(--iven-text)' }}>{s.label}</span>
            </button>
          </li>
        ))}
      </ul>

      {asking && o.kind === 'topic' && !!o.topic_id && (
        <div className="mt-3 p-3 rounded-lg" style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-grid)' }}>
          <div className="text-sm font-semibold" style={{ color: 'var(--iven-text)' }}>
            Did you recall it clean, from a blank page?
          </div>
          <div className="flex gap-2 mt-2.5">
            <button onClick={() => onComplete(o, { clean: true })} className="px-4 py-2 rounded-lg text-sm font-semibold" style={{ background: READINESS_COLOR.green, color: '#fff' }}>
              Yes, clean
            </button>
            <button onClick={() => onComplete(o, { clean: false })} className="px-4 py-2 rounded-lg text-sm font-semibold" style={quietButton}>
              Not yet
            </button>
          </div>
        </div>
      )}

      {asking && o.kind === 'exam' && (
        <form
          className="mt-3 p-3 rounded-lg flex flex-wrap items-center gap-2"
          style={{ background: 'var(--iven-bg)', border: '1px solid var(--iven-grid)' }}
          onSubmit={ev => {
            ev.preventDefault()
            const n = Number(scoreDraft)
            const score = scoreDraft.trim() !== '' && Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : null
            onComplete(o, { score })
          }}
        >
          <label htmlFor={`score-${o.id}`} className="text-sm font-semibold" style={{ color: 'var(--iven-text)' }}>Score (%)</label>
          <input
            id={`score-${o.id}`}
            inputMode="numeric"
            value={scoreDraft}
            onChange={ev => setScoreDraft(ev.target.value)}
            className="w-20 px-2 py-1.5 rounded-lg tabular-nums text-sm"
            style={field}
          />
          <button type="submit" className="px-4 py-2 rounded-lg text-sm font-semibold" style={primaryButton}>Save</button>
        </form>
      )}

      {asking && !needsAnswer(o) && (
        <button onClick={() => onComplete(o, {})} className="mt-3 px-4 py-2 rounded-lg text-sm font-semibold" style={primaryButton}>
          Mark done
        </button>
      )}

      {done && o.score !== null && (
        <div className="mt-2 tabular-nums text-sm font-semibold" style={{ color: o.score >= 90 ? READINESS_COLOR.green : 'var(--iven-text)' }}>
          Score: {o.score}%
        </div>
      )}
    </article>
  )
}
